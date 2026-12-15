import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { checkinInput, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api';

export default function CheckinPage() {
  const [result, setResult] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(checkinInput), defaultValues: { bookingCode: '' } });

  async function submit(values) {
    setResult(null);
    try {
      const response = await apiFetch('/api/v1/checkins', { method: 'POST', body: values });
      setResult(response.data);
    } catch (error) {
      setError('root.server', { message: error?.detail || 'Không thể soát vé. Vui lòng thử lại.' });
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6 p-4 sm:p-8">
      <h1 className="border-b-[3px] border-foreground pb-3 text-2xl font-black uppercase tracking-tight sm:text-3xl">
        Soát vé
      </h1>
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="checkin-code">Mã đặt chỗ từ vé hoặc mã QR</Label>
              <Input
                id="checkin-code"
                autoComplete="off"
                aria-invalid={Boolean(errors.bookingCode)}
                aria-describedby={errors.bookingCode ? 'checkin-code-error' : undefined}
                {...register('bookingCode')}
              />
              {errors.bookingCode && (
                <p id="checkin-code-error" role="alert" className="text-sm text-destructive">
                  {errors.bookingCode.message}
                </p>
              )}
            </div>
            {errors.root?.server && (
              <Alert variant="destructive">
                <AlertDescription>{errors.root.server.message}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Đang soát vé...' : 'Xác nhận soát vé'}
            </Button>
          </form>
        </CardContent>
      </Card>
      {result && (
        <Card>
          <CardContent className="space-y-2 pt-6" aria-live="polite">
            <h2 className="text-lg font-bold">Soát vé thành công</h2>
            <p>
              {result.movieTitle} · {result.cinemaName}
            </p>
            <p>Ghế: {result.seats.join(', ')}</p>
            <p>Thời gian soát vé: {formatDateTime(result.checkedInAt)}</p>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
