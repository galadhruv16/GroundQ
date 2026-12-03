import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';

describe('GroundQ scaffold', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('renders the GroundQ landing page', () => {
    render(<App />);
    expect(screen.getAllByText('GroundQ').length).toBeGreaterThan(0);
    expect(screen.getByText('Grounded knowledge.')).toBeInTheDocument();
    expect(screen.getByText('Better questions.')).toBeInTheDocument();
  });

  it('keeps the authentication entry points in the app shell', () => {
    render(<App />);
    expect(screen.getAllByRole('link', { name: 'Sign in' })[0]).toHaveAttribute(
      'href',
      '/sign-in',
    );
    expect(
      screen.getAllByRole('link', { name: 'Get started' })[0],
    ).toHaveAttribute('href', '/sign-in');
  });

  it('renders clean, consistent sign-in and sign-up pages without protocol fluff', async () => {
    window.history.pushState({}, '', '/sign-in?redirectTo=%2Fprojects%2Fabc');
    const { unmount } = render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Continue with Google/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(
      screen
        .getByRole('navigation', { name: 'Authentication mode' })
        .querySelector('a'),
    ).toHaveAttribute('href', '/sign-up?redirectTo=%2Fprojects%2Fabc');
    expect(
      screen.queryByText(/VERIFIED ACADEMIC ACCESS|Ollama Federation/i),
    ).not.toBeInTheDocument();
    unmount();

    window.history.pushState({}, '', '/sign-up');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Create your account' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Continue with Google/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(
      screen.queryByText(/INSTITUTIONAL PROTOCOL|sovereign cognitive/i),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'StrongPass1!' },
    });
    expect(screen.getByText('Strong')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Mismatch1!' },
    });
    expect(screen.getByText('Passwords do not match yet.')).toBeInTheDocument();
  });

  it('renders the password update route used by recovery links', () => {
    window.history.pushState({}, '', '/update-password');
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Choose a new password' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Show password' }),
    ).toHaveLength(2);
  });
});
