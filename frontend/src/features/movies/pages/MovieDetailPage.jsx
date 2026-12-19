import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Clock3, Film, Share2, Ticket } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { formatDate, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

const PAGE_SIZE = 10;
const formatLabels = { '2d': '2D', '3d': '3D', imax: 'IMAX' };
const ratingVariants = {
  P: 'ratingP',
  T13: 'ratingT13',
  T16: 'ratingT16',
  T18: 'ratingT18',
};
const todayInHoChiMinh = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

function MovieDetailSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(220px,340px)_1fr]">
      <Skeleton className="aspect-[2/3] w-full" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-4/5" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}

export default function MovieDetailPage() {
  const { id } = useParams();
  const [showtimePage, setShowtimePage] = useState(1);
  const movieQuery = useQuery({
    queryKey: ['public-movie', id],
    queryFn: ({ signal }) => apiFetch(`/api/v1/movies/${encodeURIComponent(id)}`, { signal }),
    enabled: Boolean(id),
  });
  const movie = movieQuery.data?.data;
  const showtimeParams = new URLSearchParams({
    page: String(showtimePage),
    pageSize: String(PAGE_SIZE),
    movieId: id ?? '',
    dateFrom: todayInHoChiMinh(),
    sort: 'startsAt',
    order: 'asc',
  });
  const showtimesQuery = useQuery({
    queryKey: ['public-showtimes-for-movie', id, showtimePage],
    queryFn: ({ signal }) => apiFetch(`/api/v1/showtimes?${showtimeParams}`, { signal }),
    enabled: Boolean(movie?.id),
  });
  const showtimes = showtimesQuery.data?.data ?? [];
  const meta = showtimesQuery.data?.meta ?? {
    page: showtimePage,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  };

  if (movieQuery.isLoading) {
    return (
      <section className="mx-auto max-w-6xl space-y-8" aria-busy="true">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Về trang chủ
        </Link>
        <MovieDetailSkeleton />
      </section>
    );
  }

  if (movieQuery.isError || !movie) {
    return (
      <section className="mx-auto max-w-4xl space-y-5">
        <Alert variant="destructive">
          <AlertTitle>
            {movieQuery.error?.status === 404
              ? 'Không tìm thấy phim'
              : 'Không tải được thông tin phim'}
          </AlertTitle>
          <AlertDescription>
            {movieQuery.error?.detail || 'Phim có thể đã được gỡ khỏi danh sách công khai.'}
          </AlertDescription>
        </Alert>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-foreground px-5 py-2 text-sm font-medium hover:bg-foreground hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Về danh sách phim
        </Link>
        {movieQuery.error?.status !== 404 && (
          <Button variant="outline" className="ml-2 min-h-11" onClick={() => movieQuery.refetch()}>
            Thử tải lại
          </Button>
        )}
      </section>
    );
  }

  return (
    <article className="mx-auto max-w-6xl space-y-10">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Về danh sách phim
      </Link>

      <section className="grid gap-7 md:grid-cols-[minmax(220px,340px)_1fr] md:gap-10">
        <div className="mx-auto aspect-[2/3] w-full max-w-[340px] overflow-hidden bg-[#191B1F] md:mx-0">
          {movie.posterUrl ? (
            <img
              src={movie.posterUrl}
              alt={`Poster phim ${movie.title}`}
              width="680"
              height="1020"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-neutral-400">
              <Film className="h-10 w-10" aria-hidden="true" />
              <span>Chưa có poster</span>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col items-start">
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Chi tiết phim
          </p>
          <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight uppercase sm:text-4xl lg:text-5xl">
            {movie.title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge variant={ratingVariants[movie.ageRating] || 'outline'}>{movie.ageRating}</Badge>
            {movie.genres.map((genre) => (
              <Badge key={genre.id} variant="outline">
                {genre.name}
              </Badge>
            ))}
          </div>

          <div className="mt-5 grid w-full gap-3 border-y border-border py-4 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Thời lượng: {movie.durationMinutes} phút</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="font-semibold">Ngôn ngữ:</span> {movie.language}
            </p>
            <p className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>
                Khởi chiếu: {movie.releaseDate ? formatDate(movie.releaseDate) : 'Đang cập nhật'}
              </span>
            </p>
          </div>

          <section className="mt-5 space-y-2" aria-labelledby="movie-synopsis-title">
            <h2 id="movie-synopsis-title" className="font-bold uppercase tracking-wide">
              Nội dung phim
            </h2>
            <p className="max-w-3xl whitespace-pre-line text-sm leading-7 text-muted-foreground sm:text-base">
              {movie.synopsis || 'Nội dung phim đang được cập nhật.'}
            </p>
          </section>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={`/share/movies/${encodeURIComponent(movie.slug)}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 border border-foreground px-5 py-2 text-sm font-medium transition-colors hover:bg-foreground hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" /> Chia sẻ phim
            </a>
            <a
              href="#showtimes-heading"
              className="inline-flex min-h-11 items-center justify-center gap-2 bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Ticket className="h-4 w-4" aria-hidden="true" /> Chọn suất chiếu
            </a>
          </div>
        </div>
      </section>

      <section id="movie-showtimes" aria-labelledby="showtimes-heading" className="space-y-5">
        <div className="border-b-[3px] border-foreground pb-3">
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Lịch chiếu
          </p>
          <h2 id="showtimes-heading" className="mt-1 text-2xl font-black tracking-tight uppercase">
            Suất chiếu đang mở bán
          </h2>
        </div>

        {showtimesQuery.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-28 w-full" />
            ))}
          </div>
        ) : showtimesQuery.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Không tải được lịch chiếu</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{showtimesQuery.error?.detail || 'Vui lòng thử lại sau.'}</span>
              <Button variant="outline" size="sm" onClick={() => showtimesQuery.refetch()}>
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        ) : showtimes.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {showtimes.map((showtime) => (
              <Card key={showtime.id}>
                <CardContent className="flex h-full flex-col justify-between gap-4 p-4 sm:p-5">
                  <div>
                    <h3 className="font-bold">{showtime.cinemaName}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {showtime.roomName} ·{' '}
                      {formatLabels[showtime.format] || showtime.format.toUpperCase()}
                    </p>
                    <p className="mt-3 text-sm font-semibold">
                      {formatDateTime(showtime.startsAt)}
                    </p>
                  </div>
                  <Link
                    to={`/showtimes/${showtime.id}/seats`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Chọn ghế <Ticket className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-10 text-center">
              <p className="font-semibold">Chưa có suất chiếu mở bán</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Vui lòng quay lại sau để xem lịch chiếu mới.
              </p>
            </CardContent>
          </Card>
        )}

        {meta.totalPages > 1 && (
          <nav
            aria-label="Phân trang suất chiếu"
            className="flex items-center justify-between border-t border-border pt-4"
          >
            <p className="text-sm text-muted-foreground">
              Trang {meta.page} / {meta.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                disabled={showtimePage <= 1}
                onClick={() => setShowtimePage((value) => value - 1)}
              >
                Trước
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={showtimePage >= meta.totalPages}
                onClick={() => setShowtimePage((value) => value + 1)}
              >
                Sau
              </Button>
            </div>
          </nav>
        )}
      </section>
    </article>
  );
}
