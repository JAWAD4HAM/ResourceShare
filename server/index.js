import { app } from './app.js';
app.listen(Number(process.env.PORT || 4000), '0.0.0.0', () => {
  console.log('API ResourceShare disponible sur le port ' + (process.env.PORT || 4000));
});
