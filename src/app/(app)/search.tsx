import { Redirect } from 'expo-router';

/** Um ecrã do telemóvel; no computador, a pesquisa abre-se por cima de qualquer página. */
export default function Search() {
  return <Redirect href="/dashboard" />;
}
