import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';

describe('App', () => {
  it('renders CustomerLayout and lazy home placeholder route', async () => {
    render(
      <App
        authInitialState={{ status: 'unauthenticated', user: null, error: null }}
        disableAutoRefresh
      />
    );
    expect(await screen.findByText('Cinema Ticket Booking')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Phim đang chiếu' })).toBeInTheDocument();
  });
});
