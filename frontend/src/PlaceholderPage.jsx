import { Link } from 'react-router';

export default function PlaceholderPage() {
  return (
    <main className="grid gap-4 p-6">
      <h1 className="text-2xl font-bold">Cinema Ticket Booking</h1>
      <Link className="underline" to="/booking-lookup">
        Tra cứu vé
      </Link>
    </main>
  );
}
