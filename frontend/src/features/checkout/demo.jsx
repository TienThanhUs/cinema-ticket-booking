import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Page } from '../../components/ui/checkout-controls.jsx';

const paths = [
  {
    role: 'guest',
    title: 'Khách vãng lai',
    description: 'Chọn bắp nước, nhập thông tin nhận vé và thanh toán bằng một lượt giữ ghế mẫu.',
    action: 'Đặt vé không cần tài khoản',
  },
  {
    role: 'customer',
    title: 'Khách đã đăng nhập',
    description: 'Đặt vé bằng lượt giữ ghế mẫu với thông tin liên hệ được điền sẵn.',
    action: 'Đặt vé với tài khoản mẫu',
  },
  {
    role: 'admin',
    title: 'Quản trị bắp nước',
    description: 'Thêm món, cập nhật giá hoặc ngừng bán món trong danh mục demo.',
    action: 'Mở quản trị bắp nước',
  },
];

export function Component() {
  const navigate = useNavigate();
  const begin = useMutation({
    mutationFn: (login) =>
      apiFetch('/api/v1/_fixtures/holds', { method: 'POST', body: JSON.stringify({ login }) }),
    onSuccess: ({ id }, login) => {
      navigate(login === 'admin' ? '/admin/concessions' : '/checkout?holdId=' + id);
    },
  });

  return (
    <Page title="Demo đặt vé và thanh toán">
      <p>
        Chọn một vai trò để thử với dữ liệu mẫu. Hộp thư Mailpit nhận vé sau khi thanh toán thành
        công.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {paths.map(({ role, title, description, action }) => (
          <Card key={role} className="flex flex-col items-start gap-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="flex-1">{description}</p>
            <Button onClick={() => begin.mutate(role)} disabled={begin.isPending}>
              {begin.isPending && begin.variables === role ? 'Đang mở…' : action}
            </Button>
          </Card>
        ))}
      </div>
      {begin.isError && (
        <p role="alert" className="text-red-800">
          {begin.error.message}
        </p>
      )}
      <Link to="/booking-lookup" className="w-fit underline">
        Tra cứu vé bằng mã đặt chỗ
      </Link>
    </Page>
  );
}
