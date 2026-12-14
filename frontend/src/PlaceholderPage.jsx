import { Link } from 'react-router';
import { ArrowRight, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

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
          <Link to="/showtimes/11111111-1111-4111-8111-111111111101/seats">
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

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="ratingP">P</Badge>
            <Badge variant="ratingT13">T13</Badge>
            <Badge variant="ratingT16">T16</Badge>
            <Badge variant="ratingT18">T18</Badge>
          </div>
          <CardTitle className="pt-2">Trạng thái tích hợp hệ thống</CardTitle>
          <CardDescription>
            Khung đặt chỗ, thanh toán giả lập, bắp nước và quản trị phân quyền đã sẵn sàng.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 text-sm font-medium">
          {import.meta.env.VITE_CHECKOUT_DEMO === 'true' && (
            <Link className="underline underline-offset-4 hover:text-muted-foreground" to="/demo/checkout">
              Thử demo đặt vé
            </Link>
          )}
          <Link
            className="underline underline-offset-4 hover:text-muted-foreground"
            to="/showtimes/11111111-1111-4111-8111-111111111102/seats"
          >
            Suất chiếu Mai (2D Phụ đề)
          </Link>
        </CardContent>
      </Card>
    </section>
  );
}
