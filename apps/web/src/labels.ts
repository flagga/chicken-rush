/** German names of the event phases (player dashboard and admin). */
export const EVENT_STATE_LABEL: Record<string, string> = {
  setup: 'Vorbereitung',
  questionnaire: 'Fragebogen-Phase',
  quiz: 'Quiz läuft',
  lobby: 'Lobby offen',
  racing: 'Rennen läuft',
  finished: 'Rennen beendet',
  published: 'Ergebnisse veröffentlicht',
};

/** Levels the admin can pick for a fun race. */
export const LEVEL_LABEL: Record<string, string> = {
  track: 'Ganze Strecke',
  buero: 'Büro',
  stall: 'Hühnerstall',
  aquarium: 'Aquarium',
  weltall: 'Weltall',
  freistadt: 'Freistadt',
  comic: 'Superhelden-Stadt',
  finale: 'Stall-Finale',
  training: 'Trainingsplatz',
};
