import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Archive, Film, Plus, Search } from 'lucide-react';
import { movieInputSchema } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable } from '@/components/ui/DataTable';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { apiFetch } from '@/lib/api';

const MOVIES_URL = '/api/v1/admin/movies';
const EMPTY_MOVIE = {
  title: '',
  slug: '',
  synopsis: '',
  posterUrl: null,
  durationMinutes: 90,
  ageRating: 'P',
  releaseDate: null,
  language: 'Tiếng Việt',
  status: 'draft',
  genreIds: [],
};

function MovieFormDialog({ open, onOpenChange, movie, genres, onSave }) {
  const initialValues = movie
    ? {
        ...movie,
        posterUrl: movie.posterUrl || null,
        releaseDate: movie.releaseDate || null,
        genreIds: movie.genres.map((genre) => genre.id),
      }
    : EMPTY_MOVIE;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(movieInputSchema),
    defaultValues: initialValues,
  });

  async function submit(values) {
    try {
      await onSave(values);
      onOpenChange(false);
    } catch (error) {
      setError('root.server', { message: error?.detail || 'Không thể lưu phim.' });
    }
  }

  const fieldError = (id, message) =>
    message ? (
      <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
        {message}
      </p>
    ) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="movie-form-title"
      className="max-h-[90vh] max-w-3xl overflow-y-auto"
    >
      <DialogHeader>
        <DialogTitle id="movie-form-title">{movie ? 'Chỉnh sửa phim' : 'Thêm phim'}</DialogTitle>
        <DialogDescription>Nhập thông tin phim và chọn các thể loại phù hợp.</DialogDescription>
      </DialogHeader>
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit(submit)}>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="movie-title" className="text-sm font-medium">
            Tên phim
          </label>
          <Input
            id="movie-title"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'movie-title-error' : undefined}
            {...register('title')}
          />
          {fieldError('movie-title', errors.title?.message)}
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="movie-slug" className="text-sm font-medium">
            Slug chia sẻ
          </label>
          <Input
            id="movie-slug"
            placeholder="ten-phim"
            aria-invalid={Boolean(errors.slug)}
            aria-describedby={errors.slug ? 'movie-slug-error' : undefined}
            {...register('slug')}
          />
          {fieldError('movie-slug', errors.slug?.message)}
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="movie-synopsis" className="text-sm font-medium">
            Mô tả
          </label>
          <textarea
            id="movie-synopsis"
            rows="4"
            className="w-full rounded-none border border-input bg-card p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-invalid={Boolean(errors.synopsis)}
            aria-describedby={errors.synopsis ? 'movie-synopsis-error' : undefined}
            {...register('synopsis')}
          />
          {fieldError('movie-synopsis', errors.synopsis?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-poster" className="text-sm font-medium">
            Đường dẫn poster
          </label>
          <Input
            id="movie-poster"
            type="url"
            aria-invalid={Boolean(errors.posterUrl)}
            aria-describedby={errors.posterUrl ? 'movie-poster-error' : undefined}
            {...register('posterUrl', { setValueAs: (value) => value || null })}
          />
          {fieldError('movie-poster', errors.posterUrl?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-duration" className="text-sm font-medium">
            Thời lượng (phút)
          </label>
          <Input
            id="movie-duration"
            type="number"
            min="1"
            max="600"
            aria-invalid={Boolean(errors.durationMinutes)}
            aria-describedby={errors.durationMinutes ? 'movie-duration-error' : undefined}
            {...register('durationMinutes', { valueAsNumber: true })}
          />
          {fieldError('movie-duration', errors.durationMinutes?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-rating" className="text-sm font-medium">
            Phân loại độ tuổi
          </label>
          <Select
            id="movie-rating"
            aria-invalid={Boolean(errors.ageRating)}
            {...register('ageRating')}
          >
            {['P', 'K', 'T13', 'T16', 'T18', 'C'].map((rating) => (
              <option key={rating}>{rating}</option>
            ))}
          </Select>
          {fieldError('movie-rating', errors.ageRating?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-release-date" className="text-sm font-medium">
            Ngày phát hành
          </label>
          <Input
            id="movie-release-date"
            type="date"
            aria-invalid={Boolean(errors.releaseDate)}
            aria-describedby={errors.releaseDate ? 'movie-release-date-error' : undefined}
            {...register('releaseDate', { setValueAs: (value) => value || null })}
          />
          {fieldError('movie-release-date', errors.releaseDate?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-language" className="text-sm font-medium">
            Ngôn ngữ
          </label>
          <Input
            id="movie-language"
            aria-invalid={Boolean(errors.language)}
            aria-describedby={errors.language ? 'movie-language-error' : undefined}
            {...register('language')}
          />
          {fieldError('movie-language', errors.language?.message)}
        </div>
        <div className="space-y-1">
          <label htmlFor="movie-status" className="text-sm font-medium">
            Trạng thái
          </label>
          <Select id="movie-status" {...register('status')}>
            <option value="draft">Bản nháp</option>
            <option value="published">Đang phát hành</option>
            <option value="archived">Đã lưu trữ</option>
          </Select>
        </div>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm font-medium">Thể loại</legend>
          {genres.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có thể loại để chọn.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              {genres.map((genre) => (
                <label
                  key={genre.id}
                  className="flex min-h-11 items-center gap-2 border border-border px-3"
                >
                  <input type="checkbox" value={genre.id} {...register('genreIds')} />
                  <span>{genre.name}</span>
                </label>
              ))}
            </div>
          )}
          {fieldError('movie-genres', errors.genreIds?.message)}
        </fieldset>
        {errors.root?.server && (
          <Alert variant="destructive" className="sm:col-span-2">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="sm:col-span-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu…' : 'Lưu phim'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export default function MoviesManagementPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('title');
  const [order, setOrder] = useState('asc');
  const [editor, setEditor] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [notice, setNotice] = useState(null);

  const params = useMemo(() => {
    const query = new URLSearchParams({ page: String(page), pageSize: '10', sort, order });
    if (search.trim()) query.set('q', search.trim());
    if (status) query.set('status', status);
    return query.toString();
  }, [page, order, search, sort, status]);

  const moviesQuery = useQuery({
    queryKey: ['admin-movies', page, search, status, sort, order],
    queryFn: ({ signal }) => apiFetch(`${MOVIES_URL}?${params}`, { signal }),
  });
  const genresQuery = useQuery({
    queryKey: ['movie-genres'],
    queryFn: ({ signal }) => apiFetch('/api/v1/genres?pageSize=100', { signal }),
  });
  const genres = genresQuery.data?.data ?? [];

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      apiFetch(id ? `${MOVIES_URL}/${id}` : MOVIES_URL, {
        method: id ? 'PUT' : 'POST',
        body: payload,
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
      queryClient.invalidateQueries({ queryKey: ['public-movies'] });
      setNotice({ type: 'success', text: variables.id ? 'Đã cập nhật phim.' : 'Đã thêm phim.' });
    },
  });
  const archiveMutation = useMutation({
    mutationFn: (id) => apiFetch(`${MOVIES_URL}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
      queryClient.invalidateQueries({ queryKey: ['public-movies'] });
      setArchiveTarget(null);
      setNotice({ type: 'success', text: 'Đã lưu trữ phim.' });
    },
  });

  const rows = moviesQuery.data?.data ?? [];
  const meta = moviesQuery.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };
  const columns = [
    {
      key: 'poster',
      label: 'Poster',
      render: (movie) =>
        movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={`Poster phim ${movie.title}`}
            loading="lazy"
            className="aspect-[2/3] w-12 bg-muted object-cover"
          />
        ) : (
          <div
            className="flex aspect-[2/3] w-12 items-center justify-center bg-muted"
            aria-label="Chưa có poster"
          >
            <Film className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </div>
        ),
    },
    {
      key: 'title',
      label: 'Tên phim',
      sortKey: 'title',
      render: (movie) => (
        <>
          <strong className="block">{movie.title}</strong>
          <span className="text-xs text-muted-foreground">{movie.slug}</span>
        </>
      ),
    },
    {
      key: 'genres',
      label: 'Thể loại',
      render: (movie) =>
        movie.genres.length
          ? movie.genres.map((genre) => (
              <Badge key={genre.id} variant="outline" className="mr-1">
                {genre.name}
              </Badge>
            ))
          : '—',
    },
    {
      key: 'durationMinutes',
      label: 'Thời lượng',
      render: (movie) => `${movie.durationMinutes} phút`,
    },
    { key: 'language', label: 'Ngôn ngữ' },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (movie) => (
        <Badge variant={movie.status === 'published' ? 'success' : 'outline'}>
          {movie.status === 'published'
            ? 'Đang phát hành'
            : movie.status === 'draft'
              ? 'Bản nháp'
              : 'Đã lưu trữ'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      cellClassName: 'text-right',
      render: (movie) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={genresQuery.isLoading || genresQuery.isError}
            onClick={() => {
              setEditor(movie);
              setEditorOpen(true);
            }}
          >
            Sửa
          </Button>
          {movie.status !== 'archived' && (
            <Button
              variant="destructive"
              size="sm"
              className="min-h-11"
              onClick={() => setArchiveTarget(movie)}
            >
              <Archive className="h-4 w-4" aria-hidden="true" /> Lưu trữ
            </Button>
          )}
          {movie.status === 'published' && (
            <a
              className="inline-flex min-h-11 items-center border border-border px-3 text-sm font-medium hover:bg-muted"
              href={`/share/movies/${encodeURIComponent(movie.slug)}`}
              target="_blank"
              rel="noreferrer"
            >
              Trang chia sẻ
            </a>
          )}
        </div>
      ),
    },
  ];
  const openCreateForm = () => {
    setEditor(null);
    setEditorOpen(true);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Danh mục nội dung
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight uppercase sm:text-3xl">
            Quản lý phim
          </h1>
        </div>
        <Button onClick={openCreateForm} disabled={genresQuery.isLoading || genresQuery.isError}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Thêm phim
        </Button>
      </div>

      {notice && (
        <Alert variant={notice.type}>
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}
      {genresQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>Không tải được thể loại</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{genresQuery.error?.detail || 'Vui lòng thử lại.'}</span>
            <Button variant="outline" size="sm" onClick={() => genresQuery.refetch()}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {archiveMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Không thể lưu trữ phim</AlertTitle>
          <AlertDescription>
            {archiveMutation.error?.detail || 'Vui lòng thử lại.'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Tìm phim"
              placeholder="Tìm theo tên phim hoặc mô tả…"
              value={search}
              className="pl-9"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            aria-label="Lọc theo trạng thái phim"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="draft">Bản nháp</option>
            <option value="published">Đang phát hành</option>
            <option value="archived">Đã lưu trữ</option>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(movie) => movie.id}
            isLoading={moviesQuery.isLoading}
            error={moviesQuery.isError ? moviesQuery.error : null}
            onRetry={() => moviesQuery.refetch()}
            emptyTitle="Chưa có phim phù hợp"
            emptyDescription="Thử đổi từ khóa hoặc trạng thái, hoặc thêm phim mới."
            emptyAction={<Button onClick={openCreateForm}>Thêm phim</Button>}
            meta={meta}
            onPageChange={setPage}
            sort={sort}
            order={order}
            onSortChange={(nextSort, nextOrder) => {
              setSort(nextSort);
              setOrder(nextOrder);
              setPage(1);
            }}
            label="Danh sách phim"
          />
        </CardContent>
      </Card>

      <MovieFormDialog
        key={`${editor?.id ?? 'new-movie'}-${editorOpen}`}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        movie={editor || null}
        genres={genres}
        onSave={(payload) => saveMutation.mutateAsync({ id: editor?.id, payload })}
      />

      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        labelledBy="archive-movie-title"
      >
        <DialogHeader>
          <DialogTitle id="archive-movie-title">Xác nhận lưu trữ phim</DialogTitle>
          <DialogDescription>
            Phim “{archiveTarget?.title}” sẽ không còn hiển thị công khai. Dữ liệu suất chiếu đã tạo
            được giữ lại.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setArchiveTarget(null)}
            disabled={archiveMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            onClick={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
            disabled={archiveMutation.isPending}
          >
            {archiveMutation.isPending ? 'Đang lưu…' : 'Lưu trữ phim'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}
