import { Redirect } from 'expo-router';

/** O calendário passou a ser a vista de mês de "Em breve". */
export default function CalendarScreen() {
  return <Redirect href="/upcoming?view=month" />;
}
