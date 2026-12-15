import { Redirect } from 'expo-router';

/** A app abre no Painel. */
export default function Home() {
  return <Redirect href="/dashboard" />;
}
