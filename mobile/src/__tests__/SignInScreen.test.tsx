import { screen, userEvent, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import SignInScreen from '@/app/(auth)/sign-in';
import { household, kid, mockApi, renderWithProviders } from './test-utils';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Link: ({ children }: { children: string }) => <Text>{children}</Text>,
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  };
});

describe('SignInScreen', () => {
  it('validates before calling the API', async () => {
    const user = userEvent.setup();
    const calls = mockApi({});
    await renderWithProviders(<SignInScreen />);
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(calls).toHaveLength(0);
  });

  it('signs a parent in and stores the token securely', async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      'POST /auth/login': () => ({
        body: {
          token: 'jwt-token',
          member: { ...kid, id: 'p1', role: 'parent', displayName: 'Mei', email: 'mei@x.test' },
          household,
        },
      }),
    });
    await renderWithProviders(<SignInScreen />);
    await user.type(screen.getByLabelText('Email'), 'mei@x.test');
    await user.type(screen.getByLabelText('Password'), 'chorewheel123');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith('chorewheel.token', 'jwt-token'),
    );
    expect(calls.find((c) => c.key === 'POST /auth/login')?.body).toEqual({
      email: 'mei@x.test',
      password: 'chorewheel123',
    });
  });

  it('lets a kid sign in with the family code and PIN', async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      'POST /auth/kid-login': () => ({ body: { token: 'kid-token', member: kid, household } }),
    });
    await renderWithProviders(<SignInScreen />);
    await user.press(screen.getByRole('tab', { name: 'I’m a kid' }));
    await user.type(screen.getByLabelText('Family code'), 'maple-2026');
    await user.type(screen.getByLabelText('Your name'), 'Ivy');
    await user.type(screen.getByLabelText('PIN'), '12a34');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(calls.find((c) => c.key === 'POST /auth/kid-login')?.body).toEqual({
        inviteCode: 'MAPLE-2026',
        displayName: 'Ivy',
        pin: '1234',
      }),
    );
  });

  it('shows the API’s message when sign-in fails', async () => {
    const user = userEvent.setup();
    mockApi({
      'POST /auth/login': () => ({
        status: 401,
        body: {
          error: { code: 'invalid_credentials', message: 'Those sign-in details do not match' },
        },
      }),
    });
    await renderWithProviders(<SignInScreen />);
    await user.type(screen.getByLabelText('Email'), 'mei@x.test');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Those sign-in details do not match')).toBeOnTheScreen();
  });
});
