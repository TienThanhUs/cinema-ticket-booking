import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useSearchParams } from 'react-router';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthState } from '@/features/auth/useAuth';
import { apiFetch } from '@/lib/api';
import { downloadCsv } from '@/lib/csv';

const ALLOWED_GROUP_BY = new Set(['day', 'week', 'month']);

export default function ReportsDashboardPage() {
  const { user } = useAuthState();
  const isManager = user?.role === 'manager';
  const [searchParams, setSearchParams] = useSearchParams();

  const [from, setFrom] = useState(() => searchParams.get('from') ?? '');
  const [to, setTo] = useState(() => searchParams.get('to') ?? '');
  const [groupBy, setGroupBy] = useState(() => {
    const initial = searchParams.get('groupBy');
    return initial && ALLOWED_GROUP_BY.has(initial) ? initial : 'day';
  });
  const [cinemaId, setCinemaId] = useState(() =>
    isManager ? '' : (searchParams.get('cinemaId') ?? '')
  );

  const isDateRangeInvalid = Boolean(from && to && from > to);

  useEffect(() => {
    const next = new URLSearchParams();
    if (from) next.set('from', from);
    if (to) next.set('to', to);
    if (groupBy !== 'day') next.set('groupBy', groupBy);
    if (!isManager && cinemaId) next.set('cinemaId', cinemaId);
    setSearchParams(next, { replace: true });
  }, [from, to, groupBy, isManager, cinemaId, setSearchParams]);

  const { data: cinemasRes } = useQuery({
    queryKey: ['admin-cinemas-options'],
    queryFn: () => apiFetch('/api/v1/admin/cinemas?pageSize=100'),
    enabled: !isManager,
    staleTime: 5 * 60_000,
  });
  const cinemas = cinemasRes?.data || [];

  const queryParams = new URLSearchParams({ groupBy });
  if (from) queryParams.set('from', from);
  if (to) queryParams.set('to', to);
  if (isManager && user?.cinemaId) {
    queryParams.set('cinemaId', user.cinemaId);
  } else if (cinemaId) {
    queryParams.set('cinemaId', cinemaId);
  }
  const qs = queryParams.toString();

  const overviewQuery = useQuery({
    queryKey: ['reports', 'overview', qs],
    queryFn: () => apiFetch(`/api/v1/reports/overview?${qs}`),
    enabled: !isDateRangeInvalid,
  });

  const revenueQuery = useQuery({
    queryKey: ['reports', 'revenue', qs],
    queryFn: () => apiFetch(`/api/v1/reports/revenue?${qs}`),
    enabled: !isDateRangeInvalid,
  });

  const occupancyQuery = useQuery({
    queryKey: ['reports', 'occupancy', qs],
    queryFn: () => apiFetch(`/api/v1/reports/occupancy?${qs}`),
    enabled: !isDateRangeInvalid,
  });

  const isLoading = overviewQuery.isLoading || revenueQuery.isLoading || occupancyQuery.isLoading;
  const isError = overviewQuery.isError || revenueQuery.isError || occupancyQuery.isError;
  const errorObj = overviewQuery.error || revenueQuery.error || occupancyQuery.error;

  const overview = overviewQuery.data?.data;
  const source = overviewQuery.data?.meta?.source;
  const revenueSeries = revenueQuery.data?.data?.series || [];
  const byMovie = revenueQuery.data?.data?.byMovie || [];
  const byCinema = occupancyQuery.data?.data?.byCinema || [];

  function handleExportRevenueCsv() {
    const headers = ['Kỳ thống kê', 'Doanh thu (VND)', 'Số vé bán', 'Số đơn đặt'];
    const rows = revenueSeries.map((row) => [
      row.period,
      row.revenue,
      row.ticketsSold,
      row.bookingsCount,
    ]);
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    downloadCsv(`revenue-report-${today}.csv`, headers, rows);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Phân tích kinh doanh
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
            Thống kê doanh thu &amp; tỉ lệ lấp đầy
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isManager && <Badge variant="secondary">Phạm vi: Cụm rạp của bạn</Badge>}
          {source === 'sample' && <Badge variant="warning">Dữ liệu mẫu (chờ bảng bookings)</Badge>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDateRangeInvalid || revenueSeries.length === 0}
            onClick={handleExportRevenueCsv}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Xuất CSV</span>
          </Button>
        </div>
      </div>

      {isDateRangeInvalid && (
        <Alert variant="destructive">
          <AlertDescription>Từ ngày không được lớn hơn Đến ngày.</AlertDescription>
        </Alert>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="report-from">Từ ngày</Label>
              <Input
                id="report-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-to">Đến ngày</Label>
              <Input
                id="report-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-groupby">Nhóm thời gian</Label>
              <Select
                id="report-groupby"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
              >
                <option value="day">Theo ngày</option>
                <option value="week">Theo tuần</option>
                <option value="month">Theo tháng</option>
              </Select>
            </div>
            {!isManager && (
              <div className="space-y-1.5">
                <Label htmlFor="report-cinema">Cụm rạp</Label>
                <Select
                  id="report-cinema"
                  value={cinemaId}
                  onChange={(e) => setCinemaId(e.target.value)}
                >
                  <option value="">Tất cả cụm rạp</option>
                  {cinemas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="flex items-end">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setFrom('');
                  setTo('');
                  setGroupBy('day');
                  setCinemaId('');
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTitle>Không thể tải dữ liệu thống kê</AlertTitle>
          <AlertDescription className="mt-2 flex items-center justify-between gap-4">
            <span>{errorObj?.detail || 'Vui lòng thử lại sau.'}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                overviewQuery.refetch();
                revenueQuery.refetch();
                occupancyQuery.refetch();
              }}
            >
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="uppercase tracking-wider">
                  Tổng doanh thu
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-black tabular-nums">
                  {formatCurrency(overview?.totalRevenue || 0)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="uppercase tracking-wider">Số vé đã bán</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-black tabular-nums">
                  {(overview?.totalTicketsSold || 0).toLocaleString('vi-VN')}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="uppercase tracking-wider">Đơn đặt chỗ</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-black tabular-nums">
                  {(overview?.totalBookings || 0).toLocaleString('vi-VN')}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="uppercase tracking-wider">
                  Tỉ lệ lấp đầy TB
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-black tabular-nums">
                  {overview?.averageOccupancyRate ?? 0}%
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Revenue Time Series Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Doanh thu theo thời gian</CardTitle>
              <CardDescription>Đơn vị tính: Đồng Việt Nam (VND)</CardDescription>
            </CardHeader>
            <CardContent>
              {revenueSeries.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn.
                </p>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#52525B' }} />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#52525B' }}
                        tickFormatter={(v) => `${Math.round(v / 1_000_000)}tr`}
                      />
                      <Tooltip
                        formatter={(val) => [formatCurrency(Number(val)), 'Doanh thu']}
                        contentStyle={{ borderRadius: 0, borderColor: '#0D0D0D' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#0D0D0D"
                        fill="#0D0D0D"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Revenue by Movie */}
            <Card>
              <CardHeader>
                <CardTitle>Doanh thu theo phim</CardTitle>
                <CardDescription>So sánh hiệu quả bán vé giữa các phim</CardDescription>
              </CardHeader>
              <CardContent>
                {byMovie.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Không có dữ liệu phim.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={byMovie}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="movieTitle" tick={{ fontSize: 11, fill: '#52525B' }} />
                        <YAxis
                          tick={{ fontSize: 12, fill: '#52525B' }}
                          tickFormatter={(v) => `${Math.round(v / 1_000_000)}tr`}
                        />
                        <Tooltip
                          formatter={(val) => [formatCurrency(Number(val)), 'Doanh thu']}
                          contentStyle={{ borderRadius: 0, borderColor: '#0D0D0D' }}
                        />
                        <Bar dataKey="revenue" fill="#0D0D0D" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Occupancy by Cinema */}
            <Card>
              <CardHeader>
                <CardTitle>Tỉ lệ lấp đầy theo cụm rạp (%)</CardTitle>
                <CardDescription>Tỉ lệ ghế đã bán trên tổng sức chứa suất chiếu</CardDescription>
              </CardHeader>
              <CardContent>
                {byCinema.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Không có dữ liệu cụm rạp.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={byCinema}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="cinemaName" tick={{ fontSize: 12, fill: '#52525B' }} />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fontSize: 12, fill: '#52525B' }}
                          unit="%"
                        />
                        <Tooltip
                          formatter={(val) => [`${val}%`, 'Tỉ lệ lấp đầy']}
                          contentStyle={{ borderRadius: 0, borderColor: '#0D0D0D' }}
                        />
                        <Bar dataKey="occupancyRate" fill="#52525B" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
