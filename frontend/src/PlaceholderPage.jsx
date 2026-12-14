import { Link } from 'react-router';
import { ArrowRight, Film, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const FEATURED_SHOWTIMES = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    title: 'Đào, Phở và Piano (IMAX)',
    cinema: 'CGV Vincom Đồng Khởi · Phòng IMAX 01',
    rating: { label: 'T13', variant: 'ratingT13' },
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    title: 'Mai (2D Phụ đề)',
    cinema: 'CGV Sư Vạn Hạnh · Phòng 03',
    rating: { label: 'T18', variant: 'ratingT18' },
  },
];

export default function PlaceholderPage({
  title = 'Cinema Ticket Booking',
  description = 'Chọn ghế trực quan, giữ chỗ tức thì và nhận vé điện tử tại hệ thống rạp Cinema VN.',
}) {
  return (
    <section className="mx-auto grid max-w-6xl gap-8">
      {/* 0.5-second Editorial Hero */}
      <div className="border border-border bg-[#0D0D0D] p-6 text-white sm:p-10">
        <p className="text-xs font-bold tracking-[0.22em] text-neutral-400 uppercase">
          CINEMA VN · ĐẶT VÉ TRỰC TUYẾN
        </p>
        <h1 className="mt-3 max-w-2xl text-3xl font-black tracking-tight uppercase sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-300 sm:text-base">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to={`/showtimes/${FEATURED_SHOWTIMES[0].id}/seats`}>
            <Button variant="invert" size="lg">
              <span>Chọn ghế ngay</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link to="/booking-lookup">
            <Button variant="outlineLight" size="lg">
              <Ticket className="h-4 w-4" aria-hidden="true" />
              <span>Tra cứu vé</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Featured Showtimes */}
      <div className="grid gap-4">
        <div className="flex items-center justify-between border-b-[3px] border-foreground pb-2">
          <h2 className="text-lg font-black tracking-tight uppercase">Suất chiếu nổi bật</h2>
          {import.meta.env.VITE_CHECKOUT_DEMO === 'true' && (
            <Link className="text-sm font-medium underline underline-offset-4" to="/demo/checkout">
              Thử demo đặt vé
            </Link>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURED_SHOWTIMES.map((showtime) => (
            <Card key={showtime.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={showtime.rating.variant}>{showtime.rating.label}</Badge>
                  <Film className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </div>
                <CardTitle className="pt-2">{showtime.title}</CardTitle>
                <CardDescription>{showtime.cinema}</CardDescription>
              </CardHeader>
              <CardContent>
                <Link to={`/showtimes/${showtime.id}/seats`}>
                  <Button variant="outline" className="w-full">
                    Chọn ghế suất này
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
