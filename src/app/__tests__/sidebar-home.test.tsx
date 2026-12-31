import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Sidebar } from '@/components/layout/sidebar';

const h = vi.hoisted(() => ({ role: undefined as string | undefined, editor: undefined as unknown }));
vi.mock('next/navigation', () => ({ usePathname: () => '/users' }));
vi.mock('@/providers', () => ({ useAuth: () => ({ user: { role: h.role, editor: h.editor } }) }));

afterEach(cleanup);

const logoHref = () => screen.getByLabelText('QuizBall HQ home').getAttribute('href');

it.each([undefined, 'admin'])('points the logo at the HQ Command Center for an admin (%s)', (role) => {
  h.role = role;
  render(<Sidebar />);
  expect(logoHref()).toBe('/hq');
});

it('points partner staff at the Freecroco section', () => {
  h.role = 'partner_staff';
  render(<Sidebar />);
  expect(logoHref()).toBe('/freecroco');
});

it('B1: shows ONLY Local questions (/hq/local) for local_editor, nothing else in HQ or CMS', () => {
  h.role = 'local_editor';
  render(<Sidebar />);
  expect(logoHref()).toBe('/hq/local');
  const navLinks = screen.getByRole('navigation', { name: 'CMS navigation' }).querySelectorAll('a');
  expect([...navLinks].map((a) => a.getAttribute('href'))).toEqual(['/hq/local']);
  expect(screen.queryByText('Analytics')).toBeNull();
  expect(screen.queryByText('Revenue')).toBeNull();
  expect(screen.queryByText('Agents')).toBeNull();
  expect(screen.queryByText('Departments')).toBeNull();
});

it('shows an editor the pages they have a right to, each with what waits there, and nothing else', () => {
  h.role = 'local_editor';
  h.editor = { rights: { desk: true, goals: true, answers: true }, waiting: { desk: 0, goals: 3, answers: null } };
  render(<Sidebar />);
  const links = () => [...screen.getByRole('navigation', { name: 'CMS navigation' }).querySelectorAll('a')];
  expect(links().map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['/hq/local', 'Local questions'], ['/hq/goals', 'Goals3'], ['/hq/answers', 'Doubtful answers']]);
  expect(screen.getByLabelText('Goals, 3 waiting')).toBeTruthy();
  expect(logoHref()).toBe('/hq/goals');
  cleanup();
  h.editor = { rights: { desk: false, goals: false, answers: true }, waiting: { desk: null, goals: null, answers: 1200 } };
  render(<Sidebar />);
  expect(links().map((a) => a.textContent)).toEqual(['Doubtful answers999+']);
  h.editor = undefined;
});

it('becomes narrow, and is still narrow on the next page load', () => {
  h.role = 'admin';
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  const narrow = () => screen.getByRole('complementary').hasAttribute('data-nav-narrow');
  render(<Sidebar />);
  expect(narrow()).toBe(false);
  fireEvent.click(screen.getByLabelText('Collapse the menu'));
  expect(narrow()).toBe(true);
  cleanup();
  render(<Sidebar />);
  expect(narrow()).toBe(true);
  fireEvent.click(screen.getByLabelText('Open the menu'));
  expect(narrow()).toBe(false);
  cleanup();
  // The phone's menu has the whole width, whatever was chosen here.
  render(<Sidebar variant="drawer" />);
  expect(screen.queryByLabelText('Collapse the menu')).toBeNull();
  vi.unstubAllGlobals();
});
