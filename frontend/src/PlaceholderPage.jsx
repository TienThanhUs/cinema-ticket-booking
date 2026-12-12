import { Link } from 'react-router';

export default function PlaceholderPage() {
  return (
    <main className="grid gap-4 p-6">
      <h1 className="text-2xl font-bold">Cinema Ticket Booking</h1>
      {import.meta.env.VITE_CHECKOUT_DEMO === 'true' && (
        <Link className="w-fit underline" to="/demo/checkout">
          Thử demo đặt vé
        </Link>
      )}
      <Link className="w-fit underline" to="/booking-lookup">
        Tra cứu vé
      </Link>
    </main>
  );
}
