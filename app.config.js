// A configuração está no app.json. Com PALO_PHONE=1 (`npm run web:phone`), o
// browser mostra os ecrãs do telemóvel em vez dos do computador, para os ver
// sem telemóvel: abrir http://localhost:8082/today?demo numa janela estreita.
module.exports = ({ config }) => {
  if (!process.env.PALO_PHONE) return config;
  return {
    ...config,
    plugins: config.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { root: './src/phone/preview' }] : p)),
    experiments: { ...config.experiments, typedRoutes: false },
  };
};
