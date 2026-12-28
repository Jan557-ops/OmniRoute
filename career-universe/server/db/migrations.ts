export interface Migration { version: number; name: string; sql: string }

const own = "id TEXT PRIMARY KEY, career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE";
const ref = (t: string) => `TEXT REFERENCES ${t}(id) DEFERRABLE INITIALLY DEFERRED`;
/** Herkunft eines abgeleiteten Datensatzes (z. B. match/<id>) – Grundlage für sauberes Zurücknehmen. */
const src = "source_type TEXT, source_id TEXT";

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "kern",
    sql: `
CREATE TABLE career(
  id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('player','coach')),
  status TEXT NOT NULL DEFAULT 'active', game_date TEXT NOT NULL, start_date TEXT NOT NULL, seed TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0,
  difficulty TEXT NOT NULL, realism TEXT NOT NULL, event_frequency TEXT NOT NULL, settings_json TEXT NOT NULL DEFAULT '{}',
  goals_json TEXT NOT NULL DEFAULT '[]', club_id TEXT, parent_club_id TEXT, season_id TEXT, person_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE competition(${own}, name TEXT NOT NULL, type TEXT NOT NULL, country TEXT, tier INTEGER NOT NULL DEFAULT 1, UNIQUE(career_id,name));
CREATE TABLE club(${own}, name TEXT NOT NULL, short TEXT NOT NULL, league_id ${ref("competition")}, color1 TEXT NOT NULL, color2 TEXT NOT NULL,
  level INTEGER NOT NULL, prestige INTEGER NOT NULL, finance INTEGER NOT NULL, wage_level INTEGER NOT NULL, philosophy TEXT NOT NULL,
  strategy TEXT NOT NULL, needs_json TEXT NOT NULL DEFAULT '[]', stadium TEXT, info_class TEXT NOT NULL DEFAULT 'simulated', UNIQUE(career_id,name));
CREATE TABLE season(${own}, label TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  club_id ${ref("club")}, league_id ${ref("competition")}, final_rank INTEGER, review_json TEXT, UNIQUE(career_id,label));
CREATE TABLE person(${own}, role TEXT NOT NULL, staff_role TEXT, name TEXT NOT NULL, birth_date TEXT, nationality TEXT, club_id ${ref("club")},
  professionalism INTEGER NOT NULL DEFAULT 50, ambition INTEGER NOT NULL DEFAULT 50, temperament INTEGER NOT NULL DEFAULT 50, loyalty_trait INTEGER NOT NULL DEFAULT 50,
  fictional INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, met_date TEXT NOT NULL, left_date TEXT, bio TEXT, outlet TEXT, former_role TEXT);
CREATE TABLE player_profile(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, position TEXT, shirt_number INTEGER, overall INTEGER, potential INTEGER,
  market_value INTEGER, mv_anchor REAL, mv_source TEXT, wage INTEGER, contract_until TEXT, squad_role TEXT, morale INTEGER NOT NULL DEFAULT 60, hierarchy INTEGER NOT NULL DEFAULT 40,
  council INTEGER NOT NULL DEFAULT 0, captain INTEGER NOT NULL DEFAULT 0, injury_until TEXT, listed INTEGER NOT NULL DEFAULT 0, info_class TEXT NOT NULL DEFAULT 'simulated', UNIQUE(person_id));
CREATE TABLE coach_profile(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, philosophy TEXT, preferred_formation TEXT, license TEXT, UNIQUE(person_id));
CREATE TABLE persona_state(${own}, reputation REAL NOT NULL, media REAL NOT NULL, fans REAL NOT NULL, morale REAL NOT NULL, fitness REAL NOT NULL DEFAULT 90,
  board REAL NOT NULL, followers INTEGER NOT NULL, injury TEXT, injury_until TEXT, UNIQUE(career_id));
CREATE TABLE relationship(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, trust REAL NOT NULL, sympathy REAL NOT NULL, respect REAL NOT NULL, loyalty REAL NOT NULL,
  last_contact TEXT, UNIQUE(person_id));
CREATE TABLE memory(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, date TEXT NOT NULL, text TEXT NOT NULL, sentiment INTEGER NOT NULL, ${src});
CREATE TABLE effect_log(${own}, date TEXT NOT NULL, target TEXT NOT NULL, person_id TEXT, delta REAL NOT NULL, reason TEXT NOT NULL, ${src});
CREATE TABLE metric(${own}, date TEXT NOT NULL, name TEXT NOT NULL, value REAL NOT NULL, UNIQUE(career_id,name,date));
CREATE TABLE story_flag(${own}, name TEXT NOT NULL, value TEXT NOT NULL, date TEXT NOT NULL, UNIQUE(career_id,name));
CREATE TABLE action(id INTEGER PRIMARY KEY AUTOINCREMENT, career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE, created_at TEXT NOT NULL,
  date_before TEXT NOT NULL, date_after TEXT, command TEXT NOT NULL, label TEXT NOT NULL, input_json TEXT, season_id TEXT);
CREATE TABLE change_log(id INTEGER PRIMARY KEY AUTOINCREMENT, career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE, action_id INTEGER NOT NULL,
  tbl TEXT NOT NULL, row_id TEXT NOT NULL, op TEXT NOT NULL, old_json TEXT);
CREATE INDEX ix_change_action ON change_log(career_id, action_id);
CREATE TABLE log_ctx(id INTEGER PRIMARY KEY CHECK(id=1), action_id INTEGER);
INSERT INTO log_ctx(id,action_id) VALUES(1,NULL);
CREATE TABLE checkpoint(id TEXT PRIMARY KEY, career_id TEXT NOT NULL REFERENCES career(id) ON DELETE CASCADE, name TEXT NOT NULL, kind TEXT NOT NULL,
  game_date TEXT NOT NULL, created_at TEXT NOT NULL, bytes INTEGER NOT NULL, data BLOB NOT NULL);
CREATE TABLE app_setting(name TEXT PRIMARY KEY, value_json TEXT NOT NULL);
`,
  },
  {
    version: 2,
    name: "sport_und_vertraege",
    sql: `
CREATE TABLE match(${own}, season_id TEXT NOT NULL ${ref("season").replace("TEXT ", "")}, competition_id TEXT NOT NULL ${ref("competition").replace("TEXT ", "")}, club_id ${ref("club")},
  team TEXT NOT NULL DEFAULT 'club' CHECK(team IN ('club','national')), date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('planned','played')),
  opponent TEXT NOT NULL, venue TEXT NOT NULL CHECK(venue IN ('H','A','N')), round TEXT, derby INTEGER NOT NULL DEFAULT 0, gf INTEGER, ga INTEGER, pens TEXT,
  minutes INTEGER, started INTEGER, goals INTEGER, assists INTEGER, rating REAL, yellow INTEGER, red INTEGER, captain INTEGER NOT NULL DEFAULT 0, motm INTEGER NOT NULL DEFAULT 0,
  injury TEXT, injury_days INTEGER, special TEXT, table_rank INTEGER, formation TEXT, tactic TEXT, possession REAL, shots INTEGER, shots_on INTEGER, opp_shots INTEGER, xg REAL, opp_xg REAL,
  passes INTEGER, corners INTEGER, fouls INTEGER, attendance INTEGER, revision INTEGER NOT NULL DEFAULT 0, info_class TEXT NOT NULL DEFAULT 'confirmed');
CREATE INDEX ix_match_season ON match(career_id, season_id, date);
CREATE TABLE match_player(${own}, match_id TEXT NOT NULL REFERENCES match(id) ON DELETE CASCADE, person_id TEXT NOT NULL ${ref("person").replace("TEXT ", "")}, started INTEGER NOT NULL, minutes INTEGER NOT NULL,
  goals INTEGER NOT NULL DEFAULT 0, assists INTEGER NOT NULL DEFAULT 0, rating REAL, slot TEXT, UNIQUE(match_id,person_id));
CREATE TABLE baseline_stat(${own}, season_label TEXT NOT NULL, club_name TEXT NOT NULL, competition TEXT NOT NULL, apps INTEGER NOT NULL, goals INTEGER NOT NULL DEFAULT 0, assists INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0, rating REAL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, yellow INTEGER NOT NULL DEFAULT 0, red INTEGER NOT NULL DEFAULT 0);
CREATE TABLE standing(${own}, season_id TEXT NOT NULL ${ref("season").replace("TEXT ", "")}, competition_id TEXT NOT NULL ${ref("competition").replace("TEXT ", "")}, team TEXT NOT NULL, rank INTEGER NOT NULL,
  played INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, drawn INTEGER NOT NULL DEFAULT 0, lost INTEGER NOT NULL DEFAULT 0, gf INTEGER NOT NULL DEFAULT 0, ga INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0,
  updated TEXT NOT NULL, UNIQUE(season_id,competition_id,team));
CREATE TABLE contract(${own}, kind TEXT NOT NULL, club_id ${ref("club")}, status TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, wage INTEGER NOT NULL, signing_bonus INTEGER NOT NULL DEFAULT 0,
  goal_bonus INTEGER NOT NULL DEFAULT 0, assist_bonus INTEGER NOT NULL DEFAULT 0, win_bonus INTEGER NOT NULL DEFAULT 0, title_bonus INTEGER NOT NULL DEFAULT 0, release_clause INTEGER, squad_role TEXT, severance_months INTEGER NOT NULL DEFAULT 0,
  signed_date TEXT NOT NULL, ended_date TEXT, paid_until TEXT NOT NULL, info_class TEXT NOT NULL DEFAULT 'confirmed');
CREATE TABLE transfer_interest(${own}, club_id TEXT NOT NULL ${ref("club").replace("TEXT ", "")}, stage TEXT NOT NULL, score REAL NOT NULL, credibility INTEGER NOT NULL, reasons_json TEXT NOT NULL, first_date TEXT NOT NULL, updated TEXT NOT NULL,
  info_class TEXT NOT NULL DEFAULT 'simulated', UNIQUE(career_id,club_id));
CREATE TABLE transfer_offer(${own}, kind TEXT NOT NULL, club_id TEXT NOT NULL ${ref("club").replace("TEXT ", "")}, origin TEXT NOT NULL, status TEXT NOT NULL, date TEXT NOT NULL, expires TEXT NOT NULL,
  fee INTEGER NOT NULL DEFAULT 0, terms_json TEXT NOT NULL, limit_json TEXT, patience INTEGER NOT NULL DEFAULT 3, agent_note TEXT, closed_date TEXT, ${src});
CREATE TABLE negotiation_round(${own}, offer_id TEXT NOT NULL REFERENCES transfer_offer(id) ON DELETE CASCADE, date TEXT NOT NULL, party TEXT NOT NULL, terms_json TEXT, message TEXT NOT NULL);
CREATE TABLE award(${own}, season_id ${ref("season")}, kind TEXT NOT NULL, name TEXT NOT NULL, date TEXT NOT NULL, note TEXT, info_class TEXT NOT NULL DEFAULT 'confirmed', ${src});
CREATE TABLE national_status(${own}, country TEXT NOT NULL, caps_before INTEGER NOT NULL DEFAULT 0, goals_before INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'none', captain INTEGER NOT NULL DEFAULT 0, coach_person_id ${ref("person")}, rivals_json TEXT NOT NULL DEFAULT '[]', UNIQUE(career_id));
CREATE TABLE callup(${own}, window TEXT NOT NULL, date TEXT NOT NULL, result TEXT NOT NULL, origin TEXT NOT NULL, tournament TEXT, note TEXT, score REAL, UNIQUE(career_id,window));
CREATE TABLE tournament(${own}, name TEXT NOT NULL, year INTEGER NOT NULL, stage TEXT NOT NULL, status TEXT NOT NULL, note TEXT, info_class TEXT NOT NULL DEFAULT 'confirmed', UNIQUE(career_id,name,year));
`,
  },
  {
    version: 3,
    name: "wirtschaft",
    sql: `
CREATE TABLE txn(${own}, account TEXT NOT NULL DEFAULT 'personal', date TEXT NOT NULL, amount INTEGER NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, period_key TEXT, ref_type TEXT, ref_id TEXT,
  info_class TEXT NOT NULL DEFAULT 'simulated', reversed INTEGER NOT NULL DEFAULT 0, ${src}, UNIQUE(career_id,account,period_key));
CREATE INDEX ix_txn_date ON txn(career_id, account, date);
CREATE TABLE obligation(${own}, name TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL, start_date TEXT NOT NULL, end_date TEXT, active INTEGER NOT NULL DEFAULT 1, ref_type TEXT, ref_id TEXT);
CREATE TABLE sponsor(${own}, name TEXT NOT NULL, industry TEXT NOT NULL, tier INTEGER NOT NULL, values_text TEXT NOT NULL, UNIQUE(career_id,name));
CREATE TABLE sponsor_deal(${own}, sponsor_id TEXT NOT NULL ${ref("sponsor").replace("TEXT ", "")}, status TEXT NOT NULL, offered TEXT NOT NULL, expires TEXT NOT NULL, start_date TEXT, end_date TEXT, months INTEGER NOT NULL, monthly INTEGER NOT NULL,
  goal_bonus INTEGER NOT NULL DEFAULT 0, posts_per_month INTEGER NOT NULL DEFAULT 1, exclusive INTEGER NOT NULL DEFAULT 1, renewal INTEGER NOT NULL DEFAULT 1, satisfaction REAL NOT NULL DEFAULT 65, limit_monthly INTEGER NOT NULL DEFAULT 0, patience INTEGER NOT NULL DEFAULT 2, log_json TEXT NOT NULL DEFAULT '[]');
CREATE TABLE property(${own}, name TEXT NOT NULL, kind TEXT NOT NULL, location TEXT NOT NULL, price INTEGER NOT NULL, rent INTEGER NOT NULL, size INTEGER NOT NULL, features_json TEXT NOT NULL, upkeep INTEGER NOT NULL, distance_km REAL NOT NULL,
  status TEXT NOT NULL, listed TEXT NOT NULL, acquired TEXT, paid INTEGER, residence INTEGER NOT NULL DEFAULT 0, look INTEGER NOT NULL DEFAULT 0);
CREATE TABLE vehicle(${own}, name TEXT NOT NULL, class TEXT NOT NULL, price INTEGER NOT NULL, rent INTEGER NOT NULL, upkeep INTEGER NOT NULL, condition REAL NOT NULL, mileage INTEGER NOT NULL, value INTEGER NOT NULL, status TEXT NOT NULL, listed TEXT NOT NULL, acquired TEXT, paid INTEGER, color TEXT NOT NULL);
CREATE TABLE business(${own}, name TEXT NOT NULL, sector TEXT NOT NULL, price INTEGER NOT NULL, monthly INTEGER NOT NULL, risk REAL NOT NULL, status TEXT NOT NULL, acquired TEXT, value INTEGER NOT NULL);
`,
  },
  {
    version: 4,
    name: "kommunikation_und_story",
    sql: `
CREATE TABLE news(${own}, date TEXT NOT NULL, category TEXT NOT NULL, headline TEXT NOT NULL, body TEXT NOT NULL, outlet TEXT NOT NULL, author TEXT NOT NULL, credibility INTEGER NOT NULL, info_class TEXT NOT NULL, persons_json TEXT NOT NULL DEFAULT '[]', is_read INTEGER NOT NULL DEFAULT 0, importance INTEGER NOT NULL DEFAULT 1, ${src});
CREATE INDEX ix_news_date ON news(career_id, date);
CREATE TABLE message(${own}, channel TEXT NOT NULL, person_id ${ref("person")}, sender_name TEXT, direction TEXT NOT NULL, date TEXT NOT NULL, subject TEXT, text TEXT NOT NULL, options_json TEXT, answered TEXT, is_read INTEGER NOT NULL DEFAULT 0, link TEXT, ai INTEGER NOT NULL DEFAULT 0, ${src});
CREATE INDEX ix_message_person ON message(career_id, channel, person_id, date);
CREATE TABLE social_post(${own}, date TEXT NOT NULL, author TEXT NOT NULL, handle TEXT NOT NULL, own_post INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, text TEXT NOT NULL, likes INTEGER NOT NULL DEFAULT 0, liked INTEGER NOT NULL DEFAULT 0, parent_id TEXT REFERENCES social_post(id) ON DELETE CASCADE, deal_id TEXT, ${src});
CREATE TABLE interview(${own}, kind TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, status TEXT NOT NULL, person_id ${ref("person")}, context TEXT NOT NULL, summary TEXT, offer_id TEXT, score REAL, ${src});
CREATE TABLE interview_question(${own}, interview_id TEXT NOT NULL REFERENCES interview(id) ON DELETE CASCADE, ord INTEGER NOT NULL, asker TEXT NOT NULL, question TEXT NOT NULL, options_json TEXT NOT NULL, answer TEXT, tone TEXT, reaction TEXT);
CREATE TABLE event_instance(${own}, template_id TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, date TEXT NOT NULL, due TEXT NOT NULL, status TEXT NOT NULL, text TEXT NOT NULL, background TEXT NOT NULL, trigger_text TEXT NOT NULL, probability REAL NOT NULL, cast_json TEXT NOT NULL, choices_json TEXT NOT NULL,
  choice TEXT, outcome TEXT, resolved TEXT, chain_id TEXT NOT NULL, parent_id TEXT, info_class TEXT NOT NULL DEFAULT 'simulated', ${src});
CREATE INDEX ix_event_tpl ON event_instance(career_id, template_id, date);
CREATE TABLE decision(${own}, date TEXT NOT NULL, area TEXT NOT NULL, title TEXT NOT NULL, choice TEXT NOT NULL, consequence TEXT, ref_type TEXT, ref_id TEXT);
CREATE TABLE scheduled(${own}, due TEXT NOT NULL, kind TEXT NOT NULL, payload_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', ${src});
CREATE INDEX ix_scheduled ON scheduled(career_id, status, due);
CREATE TABLE custom_template(${own}, template_id TEXT NOT NULL, data_json TEXT NOT NULL, origin TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, UNIQUE(career_id,template_id));
CREATE TABLE task(${own}, title TEXT NOT NULL, detail TEXT, due TEXT, status TEXT NOT NULL DEFAULT 'open', link TEXT, dedupe TEXT, created TEXT NOT NULL, ${src});
CREATE TABLE appointment(${own}, date TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'planned', detail TEXT, ref_type TEXT, ref_id TEXT, dedupe TEXT);
CREATE TABLE chronicle(${own}, date TEXT NOT NULL, season_id ${ref("season")}, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, importance INTEGER NOT NULL DEFAULT 1, info_class TEXT NOT NULL DEFAULT 'confirmed', ${src});
CREATE TABLE agent_profile(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, status TEXT NOT NULL, experience INTEGER NOT NULL, negotiation INTEGER NOT NULL, loyalty INTEGER NOT NULL, network INTEGER NOT NULL, reputation INTEGER NOT NULL, commission REAL NOT NULL, style TEXT NOT NULL, since TEXT, ended TEXT, UNIQUE(person_id));
CREATE TABLE ai_suggestion(${own}, role TEXT NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, payload_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', provider TEXT NOT NULL);
`,
  },
  {
    version: 5,
    name: "trainer",
    sql: `
CREATE TABLE club_state(${own}, club_id TEXT NOT NULL ${ref("club").replace("TEXT ", "")}, transfer_budget INTEGER NOT NULL DEFAULT 0, wage_budget INTEGER NOT NULL DEFAULT 0, vision TEXT NOT NULL, image REAL NOT NULL DEFAULT 50, stadium INTEGER NOT NULL DEFAULT 1, training INTEGER NOT NULL DEFAULT 1, academy INTEGER NOT NULL DEFAULT 1, scouting INTEGER NOT NULL DEFAULT 1,
  capacity INTEGER NOT NULL DEFAULT 20000, last_talk TEXT, UNIQUE(career_id,club_id));
CREATE TABLE objective(${own}, season_id TEXT NOT NULL ${ref("season").replace("TEXT ", "")}, title TEXT NOT NULL, metric TEXT NOT NULL, target REAL NOT NULL, weight INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'open', info_class TEXT NOT NULL DEFAULT 'simulated', origin TEXT NOT NULL DEFAULT 'board');
CREATE TABLE promise(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, kind TEXT NOT NULL, target REAL NOT NULL, start_date TEXT NOT NULL, due TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', text TEXT NOT NULL);
CREATE TABLE staff_profile(${own}, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, ability INTEGER NOT NULL, teaching INTEGER NOT NULL, analysis INTEGER NOT NULL, motivation INTEGER NOT NULL, wage INTEGER NOT NULL, specialty TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', UNIQUE(person_id));
CREATE TABLE tactic(${own}, name TEXT NOT NULL, formation TEXT NOT NULL, philosophy TEXT NOT NULL, pressing INTEGER NOT NULL, line INTEGER NOT NULL, width INTEGER NOT NULL, tempo INTEGER NOT NULL, notes TEXT, familiarity REAL NOT NULL DEFAULT 20, main INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE match_plan(${own}, match_id TEXT NOT NULL REFERENCES match(id) ON DELETE CASCADE, tactic_id ${ref("tactic")}, approach TEXT NOT NULL, focus TEXT, lineup_json TEXT NOT NULL DEFAULT '[]', UNIQUE(match_id));
CREATE TABLE project(${own}, club_id TEXT NOT NULL ${ref("club").replace("TEXT ", "")}, kind TEXT NOT NULL, level INTEGER NOT NULL, cost INTEGER NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE squad_transfer(${own}, direction TEXT NOT NULL, person_id ${ref("person")}, name TEXT NOT NULL, position TEXT, overall INTEGER, birth_date TEXT, other_club TEXT NOT NULL, fee INTEGER NOT NULL DEFAULT 0, wage INTEGER NOT NULL DEFAULT 0, years INTEGER NOT NULL DEFAULT 3, status TEXT NOT NULL, date TEXT NOT NULL, note TEXT, info_class TEXT NOT NULL DEFAULT 'planned');
`,
  },
  {
    version: 6,
    name: "vorgeschichte",
    sql: `
ALTER TABLE baseline_stat ADD COLUMN motm INTEGER NOT NULL DEFAULT 0;
ALTER TABLE baseline_stat ADD COLUMN until TEXT;
ALTER TABLE match ADD COLUMN venue_open INTEGER NOT NULL DEFAULT 0;
ALTER TABLE contract ADD COLUMN approx INTEGER NOT NULL DEFAULT 0;
`,
  },
  {
    version: 7,
    name: "feed",
    sql: `
ALTER TABLE social_post ADD COLUMN pictures_json TEXT;
ALTER TABLE social_post ADD COLUMN card_json TEXT;
ALTER TABLE social_post ADD COLUMN club_id TEXT;
`,
  },
  {
    version: 8,
    name: "verabredungen",
    sql: `
ALTER TABLE message ADD COLUMN plan TEXT;
ALTER TABLE appointment ADD COLUMN plan TEXT;
`,
  },
  {
    version: 9,
    name: "internet",
    sql: `
CREATE TABLE trip(${own}, dest TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, site TEXT NOT NULL, cabin TEXT NOT NULL, extras_json TEXT NOT NULL DEFAULT '[]', people_json TEXT NOT NULL DEFAULT '[]', price INTEGER NOT NULL, dep TEXT NOT NULL, home TEXT NOT NULL, stay_json TEXT, ride_json TEXT, late INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'booked', booked TEXT NOT NULL);
CREATE TABLE purchase(${own}, item TEXT NOT NULL, site TEXT NOT NULL, price INTEGER NOT NULL, person_id ${ref("person")}, date TEXT NOT NULL, due TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ordered');
ALTER TABLE property ADD COLUMN dest TEXT;
ALTER TABLE property ADD COLUMN haggle_json TEXT;
ALTER TABLE vehicle ADD COLUMN haggle_json TEXT;
`,
  },
  {
    version: 10,
    name: "kommentare",
    sql: `
ALTER TABLE social_post ADD COLUMN thread_json TEXT;
`,
  },
  {
    version: 11,
    name: "hinweise",
    sql: `
CREATE TABLE alert(${own}, date TEXT NOT NULL, level INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, text TEXT, link TEXT, seen INTEGER NOT NULL DEFAULT 0, ${src});
CREATE INDEX ix_alert ON alert(career_id, seen, level);
CREATE TABLE moment(${own}, date TEXT NOT NULL, key TEXT NOT NULL, vars_json TEXT NOT NULL DEFAULT '{}', person_id ${ref("person")}, status TEXT NOT NULL DEFAULT 'open', choice TEXT, ${src});
CREATE INDEX ix_moment ON moment(career_id, status, date);
CREATE TABLE jersey(${own}, match_id ${ref("match")}, kind TEXT NOT NULL, who TEXT, number INTEGER, price INTEGER NOT NULL, bought TEXT NOT NULL, date TEXT NOT NULL);
`,
  },
  {
    version: 12,
    name: "wohnorte",
    sql: `
ALTER TABLE person ADD COLUMN home TEXT;
`,
  },
  {
    version: 13,
    name: "trikotart_und_mannschaft",
    sql: `
ALTER TABLE jersey ADD COLUMN kit TEXT;
ALTER TABLE person ADD COLUMN lineup TEXT;
`,
  },
  {
    version: 14,
    name: "karte_und_saisonzahlen",
    sql: `
CREATE TABLE place(${own}, key TEXT, kind TEXT NOT NULL, name TEXT NOT NULL, note TEXT, lat REAL, lon REAL, person_id ${ref("person")}, hidden INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL);
CREATE UNIQUE INDEX ix_place ON place(career_id, key);
ALTER TABLE baseline_stat ADD COLUMN parts_json TEXT;
`,
  },
  {
    version: 15,
    name: "spielorte_und_auslosungen",
    sql: `
ALTER TABLE match ADD COLUMN place_json TEXT;
CREATE TABLE draw(${own}, competition TEXT NOT NULL, round TEXT, date TEXT NOT NULL, items_json TEXT NOT NULL DEFAULT '[]', seen INTEGER NOT NULL DEFAULT 0);
`,
  },
];
