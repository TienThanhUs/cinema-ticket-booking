import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Film, Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

const PAGE_SIZE = 12;
const ratingVariants = {
  P: 'ratingP',
  T13: 'ratingT13',
  T16: 'ratingT16',
  T18: 'ratingT18',
};

function MovieCard({ movie }) {
  return (
    <Link
      to={`/movies/${movie.id}`}
      className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
    >
      <article className="h-full">
        <div className="relative aspect-[2/3] overflow-hidden bg-muted">
          {movie.posterUrl ? (
            <img
              src={movie.posterUrl}
              alt={`Poster phim ${movie.title}`}
              width="360"
              height="540"
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#191B1F] text-neutral-400">
              <Film className="h-8 w-8" aria-hidden="true" />
              <span className="px-4 text-center text-xs">Chưa có poster</span>
            </div>
          )}
          <Badge
            variant={ratingVariants[movie.ageRating] || 'outline'}
            className="absolute top-3 left-3"
          >
            {movie.ageRating}
          </Badge>
        </div>
        <div className="space-y-2 pt-3">
          <h2 className="line-clamp-2 text-base font-bold leading-snug uppercase tracking-tight group-hover:underline">
            {movie.title}
          </h2>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {movie.genres.map((genre) => genre.name).join(' · ') || movie.language}
          </p>
          <p className="text-xs text-muted-foreground">{movie.durationMinutes} phút</p>
          <p className="text-xs text-muted-foreground">{movie.language}</p>
          {movie.synopsis && (
            <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
              {movie.synopsis}
            </p>
          )}
        </div>
      </article>
    </Link>
  );
}

export default function MoviesHomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [page, setPage] = useState(1);
  const [catalogScope, setCatalogScope] = useState('showing');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const genresQuery = useQuery({
    queryKey: ['public-genres'],
    queryFn: ({ signal }) => apiFetch('/api/v1/genres?pageSize=20', { signal }),
    staleTime: 5 * 60_000,
  });

  const params = useMemo(() => {
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
      sort: 'title',
      order: 'asc',
    });
    if (catalogScope === 'showing') query.set('nowShowing', 'true');
    if (debouncedSearch) query.set('q', debouncedSearch);
    if (selectedGenre) query.set('genreId', selectedGenre);
    return query.toString();
  }, [page, debouncedSearch, catalogScope, selectedGenre]);

  const moviesQuery = useQuery({
    queryKey: ['public-movies', catalogScope, page, debouncedSearch, selectedGenre],
    queryFn: ({ signal }) => apiFetch(`/api/v1/movies?${params}`, { signal }),
  });

  const genres = genresQuery.data?.data ?? [];

  const movies = moviesQuery.data?.data ?? [];
  const meta = moviesQuery.data?.meta ?? { page, pageSize: PAGE_SIZE, total: 0, totalPages: 1 };
  const suggestions = debouncedSearch ? movies.slice(0, 5) : [];
  const searchIsDebouncing = search.trim() !== debouncedSearch;

  function openMovie(movie) {
    setSearchFocused(false);
    setActiveSuggestion(-1);
    navigate(`/movies/${movie.id}`);
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault();
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault();
      setActiveSuggestion((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
    } else if (event.key === 'Enter' && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
      event.preventDefault();
      openMovie(suggestions[activeSuggestion]);
    } else if (event.key === 'Escape') {
      setSearchFocused(false);
      setActiveSuggestion(-1);
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    if (search.trim() !== debouncedSearch) {
      setDebouncedSearch(search.trim());
      setPage(1);
      return;
    }
    if (suggestions.length === 1) openMovie(suggestions[0]);
    else setSearchFocused(true);
  }

  return (
    <section className="mx-auto max-w-7xl space-y-10">
      <header className="relative overflow-visible bg-[#0D0D0D] px-5 py-9 text-white sm:px-9 sm:py-12 lg:px-12 lg:py-14">
        <p className="text-xs font-bold tracking-[0.22em] text-neutral-400 uppercase">
          CINEMA VN · ĐẶT VÉ TRỰC TUYẾN
        </p>
        <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight tracking-tight uppercase sm:text-4xl lg:text-5xl">
          Phim đang chiếu
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-300 sm:text-base">
          Tìm bộ phim bạn muốn xem và chọn suất chiếu phù hợp.
        </p>
        {import.meta.env.VITE_CHECKOUT_DEMO === 'true' && (
          <Link
            to="/demo/checkout"
            className="mt-5 inline-flex min-h-11 items-center border border-white px-4 py-2 text-sm font-bold text-white hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Thử demo đặt vé
          </Link>
        )}

        <form className="relative mt-7 max-w-2xl" role="search" onSubmit={submitSearch}>
          <label className="sr-only" htmlFor="movie-search">
            Tìm phim đang chiếu
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-neutral-500"
                aria-hidden="true"
              />
              <Input
                id="movie-search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchFocused && Boolean(debouncedSearch)}
                aria-controls="movie-suggestions"
                aria-activedescendant={
                  activeSuggestion >= 0 ? `movie-suggestion-${activeSuggestion}` : undefined
                }
                autoComplete="off"
                className="min-h-12 border-white/25 bg-white pl-10 pr-10 text-foreground placeholder:text-neutral-500"
                placeholder="Tìm theo tên phim hoặc mô tả…"
                value={search}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
                onKeyDown={handleSearchKeyDown}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                  setActiveSuggestion(-1);
                }}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa nội dung tìm kiếm"
                  className="absolute top-1.5 right-1.5 inline-flex h-9 w-9 items-center justify-center text-neutral-500 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <Button
              type="submit"
              className="min-h-12 bg-[#E11D48] px-6 font-bold text-white hover:bg-[#BE123C]"
            >
              Tìm phim
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {genres.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre('');
                    setPage(1);
                  }}
                  className={`min-h-9 border px-3 text-xs font-bold transition-colors ${
                    !selectedGenre
                      ? 'border-white bg-white text-black'
                      : 'border-white/30 bg-transparent text-neutral-300 hover:border-white hover:text-white'
                  }`}
                >
                  Tất cả
                </button>
                {genres.map((genre) => (
                  <button
                    key={genre.id}
                    type="button"
                    onClick={() => {
                      setSelectedGenre((curr) => (curr === genre.id ? '' : genre.id));
                      setPage(1);
                    }}
                    className={`min-h-9 border px-3 text-xs font-bold transition-colors ${
                      selectedGenre === genre.id
                        ? 'border-[#E11D48] bg-[#E11D48] text-white'
                        : 'border-white/30 bg-transparent text-neutral-300 hover:border-white hover:text-white'
                    }`}
                  >
                    {genre.name}
                  </button>
                ))}
              </>
            )}
            <Link
              to="/showtimes"
              className="ml-auto inline-flex min-h-9 items-center gap-1 border border-white/40 px-3 text-xs font-bold text-white hover:bg-white hover:text-black"
            >
              Xem lịch chiếu đầy đủ
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {searchFocused && Boolean(debouncedSearch) && (
            <div
              id="movie-suggestions"
              role="listbox"
              aria-label="Gợi ý phim"
              className="absolute inset-x-0 top-full z-30 mt-1 border border-border bg-white text-foreground shadow-xl"
            >
              {searchIsDebouncing || moviesQuery.isFetching ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">Đang tìm phim…</p>
              ) : moviesQuery.isError ? (
                <p className="px-4 py-3 text-sm text-destructive">Không thể tải gợi ý phim.</p>
              ) : suggestions.length ? (
                suggestions.map((movie, index) => (
                  <button
                    id={`movie-suggestion-${index}`}
                    key={movie.id}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    className={`flex min-h-14 w-full items-center gap-3 border-b border-border px-4 py-2 text-left last:border-b-0 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none ${activeSuggestion === index ? 'bg-muted' : ''}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => openMovie(movie)}
                  >
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt=""
                        width="32"
                        height="48"
                        className="h-12 w-8 shrink-0 object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-8 shrink-0 items-center justify-center bg-muted">
                        <Film className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{movie.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {movie.genres.map((genre) => genre.name).join(' · ') || movie.language}
                      </span>
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ))
              ) : (
                <p className="px-4 py-3 text-sm text-muted-foreground">
                  Không tìm thấy phim đang chiếu phù hợp.
                </p>
              )}
            </div>
          )}
        </form>
      </header>

      <section aria-labelledby="movies-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-[3px] border-foreground pb-3">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
              {catalogScope === 'showing' ? 'Phim có suất mở bán' : 'Danh mục phim'}
            </p>
            <h2 id="movies-heading" className="mt-1 text-2xl font-black tracking-tight uppercase">
              {debouncedSearch
                ? `Kết quả cho “${debouncedSearch}”`
                : catalogScope === 'showing'
                  ? 'Đang chiếu'
                  : 'Tất cả phim'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={catalogScope === 'showing' ? 'default' : 'outline'}
              aria-pressed={catalogScope === 'showing'}
              onClick={() => {
                setCatalogScope('showing');
                setPage(1);
              }}
            >
              Đang chiếu
            </Button>
            <Button
              type="button"
              size="sm"
              variant={catalogScope === 'all' ? 'default' : 'outline'}
              aria-pressed={catalogScope === 'all'}
              onClick={() => {
                setCatalogScope('all');
                setPage(1);
              }}
            >
              Tất cả phim
            </Button>
            <span className="text-sm text-muted-foreground">{meta.total} phim</span>
          </div>
        </div>

        {moviesQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>Không tải được danh sách phim</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{moviesQuery.error?.detail || 'Vui lòng kiểm tra kết nối rồi thử lại.'}</span>
              <Button variant="outline" size="sm" onClick={() => moviesQuery.refetch()}>
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {moviesQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="space-y-3">
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : movies.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {movies.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
        ) : !moviesQuery.isError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <Film className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div>
                <h3 className="font-bold">
                  {debouncedSearch
                    ? 'Không tìm thấy phim phù hợp'
                    : catalogScope === 'showing'
                      ? 'Hiện chưa có phim mở bán'
                      : 'Chưa có phim được công bố'}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {debouncedSearch
                    ? 'Thử tìm bằng tên phim khác.'
                    : catalogScope === 'showing'
                      ? 'Các phim sẽ xuất hiện tại đây khi có suất chiếu đang mở bán.'
                      : 'Danh mục sẽ hiển thị khi phim được công bố.'}
                </p>
              </div>
              {debouncedSearch && (
                <Button variant="outline" onClick={() => setSearch('')}>
                  Xóa tìm kiếm
                </Button>
              )}
            </CardContent>
          </Card>
        ) : null}

        {meta.totalPages > 1 && (
          <nav
            aria-label="Phân trang phim"
            className="flex items-center justify-between border-t border-border pt-4"
          >
            <p className="text-sm text-muted-foreground">
              Trang {meta.page} / {meta.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Trước
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Sau
              </Button>
            </div>
          </nav>
        )}
      </section>
    </section>
  );
}
