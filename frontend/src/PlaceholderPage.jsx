import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function PlaceholderPage({
  title = 'Cinema Ticket Booking',
  description = 'Chức năng đang được nhóm phát triển theo lộ trình đồ án.',
}) {
  return (
    <section className="mx-auto max-w-4xl py-4">
      <div className="mb-6 border-b-[3px] border-foreground pb-3">
        <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
          CINEMA VN · MODULE SẴN SÀNG TÍCH HỢP
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-foreground uppercase sm:text-3xl">
          {title}
        </h1>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="ratingP">P</Badge>
            <Badge variant="ratingT13">T13</Badge>
            <Badge variant="ratingT16">T16</Badge>
            <Badge variant="ratingT18">T18</Badge>
          </div>
          <CardTitle className="pt-2">Trạng thái tích hợp</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Khung bố cục, hệ màu tương phản cao và phân quyền định tuyến đã sẵn sàng để tích hợp nội
            dung chi tiết.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
