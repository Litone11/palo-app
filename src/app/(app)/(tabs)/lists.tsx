import { Redirect } from 'expo-router';

/** As listas são um ecrã do telemóvel; no computador estão na barra lateral. */
export default function Lists() {
  return <Redirect href="/dashboard" />;
}
