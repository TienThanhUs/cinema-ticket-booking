import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';

describe('App', () => {
  it('renders lazy placeholder route', async () => {
    render(<App />);
    expect(await screen.findByText('Cinema Ticket Booking')).toBeInTheDocument();
  });
});
