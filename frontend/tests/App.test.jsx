import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';

afterEach(() => {
  cleanup();
});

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

  it('opens the actual lookup page from desktop and mobile navigation and preserves both URLs', async () => {
    render(
      <App
        authInitialState={{ status: 'unauthenticated', user: null, error: null }}
        disableAutoRefresh
      />
    );

    const lookupInput = () => screen.findByLabelText('Mã đặt chỗ');
    const navigateTo = (path) => {
      act(() => {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    };

    const desktopNav = screen.getByRole('navigation', { name: 'Điều hướng chính phải' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: 'Tra cứu vé' }));
    expect(await lookupInput()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /CINEMA VN/ }));
    expect(await screen.findByRole('heading', { name: 'Phim đang chiếu' })).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Điều hướng nhanh di động' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Tra cứu vé' }));
    expect(await lookupInput()).toBeInTheDocument();

    navigateTo('/booking-lookup');
    expect(await lookupInput()).toBeInTheDocument();

    navigateTo('/tickets/lookup');
    expect(await lookupInput()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/booking-lookup');
  });
});
