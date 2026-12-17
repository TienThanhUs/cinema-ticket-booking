import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function DataTable({
  columns,
  rows,
  getRowId,
  isLoading,
  error,
  onRetry,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Thử thay đổi từ khóa hoặc bộ lọc.',
  emptyAction,
  meta,
  onPageChange,
  sort,
  order = 'asc',
  onSortChange,
  label = 'Bảng dữ liệu',
}) {
  if (isLoading) {
    return (
      <div className="space-y-3 p-6" aria-busy="true" aria-label="Đang tải dữ liệu">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-4/5" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertTitle>Không thể tải dữ liệu</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-4">
            <span>{error?.detail || 'Vui lòng thử lại sau.'}</span>
            <Button variant="outline" size="sm" className="min-h-11" onClick={onRetry}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!rows?.length) {
    return (
      <div className="p-10 text-center">
        <p className="font-semibold text-foreground">{emptyTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">{emptyDescription}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <>
      <Table aria-label={label}>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.key} className={column.headerClassName}>
                {column.sortKey && onSortChange ? (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-2 text-left font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() =>
                      onSortChange(
                        column.sortKey,
                        sort === column.sortKey && order === 'asc' ? 'desc' : 'asc'
                      )
                    }
                    aria-label={`Sắp xếp theo ${column.label}`}
                  >
                    {column.label}
                    {sort === column.sortKey ? (order === 'asc' ? '↑' : '↓') : null}
                  </button>
                ) : (
                  column.label
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={getRowId(row)}>
              {columns.map((column) => (
                <TableCell key={column.key} className={column.cellClassName}>
                  {column.render ? column.render(row) : row[column.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {meta && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 text-sm sm:px-6">
          <p className="text-muted-foreground">
            Trang <strong>{meta.page}</strong> / {meta.totalPages} · Tổng{' '}
            <strong>{meta.total}</strong> mục
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
            >
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange(meta.page + 1)}
            >
              Sau
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
