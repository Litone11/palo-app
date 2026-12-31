import { Redirect } from 'expo-router';

/** Um ecrã que só existe no computador: no telemóvel, abre-se o Hoje. */
export default function ToToday() {
  return <Redirect href="/today" />;
}
