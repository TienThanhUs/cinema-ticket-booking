import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
      <p className="text-7xl font-black tracking-tight text-foreground sm:text-8xl">404</p>
      <h1 className="mt-4 text-2xl font-bold uppercase tracking-tight text-foreground">
        Không tìm thấy trang
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/">
          <Button size="lg">Về trang chủ</Button>
        </Link>
        <Link to="/showtimes">
          <Button variant="outline" size="lg">
            Xem lịch chiếu
          </Button>
        </Link>
      </div>
    </section>
  );
}
