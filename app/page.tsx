import { redirect } from 'next/navigation';
import HomeDailyPlannerClient from './HomeDailyPlannerClient';

type HomePageProps = {
  searchParams?: { view?: string; date?: string };
};

/** Bare `/` opens Weekly Overview; planner routes use `?view=` or `?date=`. */
export default function Home({ searchParams }: HomePageProps) {
  const view = searchParams?.view;
  const date = searchParams?.date;

  if (!view && !date) {
    redirect('/weekly-overview');
  }

  return <HomeDailyPlannerClient />;
}