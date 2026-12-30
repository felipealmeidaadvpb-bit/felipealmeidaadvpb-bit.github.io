'use strict';
const CONTINENTES = {
  americas: 'AG AI AR AW BB BL BM BO BQ BR BS BZ CA CL CO CR CU CW DM DO EC FK GD GF GL GP GT GY HN HT JM KN KY LC MF MQ MS MX NI PA PE PM PR PY SR SV SX TC TT US UY VC VE VG VI',
  europa: 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  asia: 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS',
};
for (const k in CONTINENTES) CONTINENTES[k] = new Set(CONTINENTES[k].split(' '));

const FAIXAS = [
  ['mundo', 'Mundo'], ['brasil', 'Brasil'], ['americas', 'Américas'], ['europa', 'Europa'],
  ['africa', 'África'], ['asia', 'Ásia'], ['oceania', 'Oceania'], ['guardadas', 'Guardadas'],
];
const GENEROS = [
  ['Ambiente', 'ambient', 'chillout', 'lounge'],
  ['Anos 30 a 50', '1930', '1940', '1950', 'big band', 'swing'],
  ['Anos 60 a 80', '1960', '1970', '1980'],
  ['Blues', 'blues'],
  ['Clássica', 'classical', 'clássica', 'opera'],
  ['Cultura e debates', 'culture', 'talk', 'cultura'],
  ['Eletrônica', 'electronic', 'house', 'techno'],
  ['Esportes', 'sports', 'deportes', 'esportes'],
  ['Folclórica e regional', 'folk', 'world music'],
  ['Infantil', 'children', 'kids', 'infantil'],
  ['Jazz', 'jazz'],
  ['Latina', 'salsa', 'latin', 'tango'],
  ['MPB, samba e bossa nova', 'mpb', 'samba', 'bossa'],
  ['Notícias', 'news', 'noticias', 'notícias'],
  ['Pop', 'pop'],
  ['Religiosa', 'christian', 'gospel', 'religious', 'católica'],
  ['Rock', 'rock'],
  ['Sertanejo e forró', 'sertanejo', 'forró', 'forro'],
];
const IDIOMAS = { portuguese: 'português', 'brazilian portuguese': 'português', english: 'inglês', 'american english': 'inglês', 'british english': 'inglês', spanish: 'espanhol', french: 'francês', german: 'alemão', italian: 'italiano', russian: 'russo', arabic: 'árabe', japanese: 'japonês', chinese: 'chinês', dutch: 'holandês', greek: 'grego', turkish: 'turco', polish: 'polonês', hindi: 'híndi', ukrainian: 'ucraniano', romanian: 'romeno', hungarian: 'húngaro', czech: 'tcheco', swedish: 'sueco', norwegian: 'norueguês', danish: 'dinamarquês', finnish: 'finlandês', croatian: 'croata', serbian: 'sérvio', bulgarian: 'búlgaro', indonesian: 'indonésio', malay: 'malaio', thai: 'tailandês', vietnamese: 'vietnamita', korean: 'coreano', hebrew: 'hebraico', persian: 'persa', catalan: 'catalão', swahili: 'suaíli', slovak: 'eslovaco', slovenian: 'esloveno', tamil: 'tâmil', urdu: 'urdu', bengali: 'bengali', afrikaans: 'africâner' };
