import { Tabs } from 'expo-router';

import { C } from './look';

const screens = ['today', 'upcoming', 'lists', 'notes'];

/** Os quatro ecrãs da barra. Ficam todos abertos: mudar de um para outro não perde onde se estava. */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => null} backBehavior="none" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      {/* Só aparecem os ecrãs que estão aqui. */}
      {screens.map((name) => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}
