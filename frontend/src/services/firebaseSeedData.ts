import { collection, doc, getDocs, limit, query, writeBatch } from "firebase/firestore";
import { firestoreDb } from "../firebase";

const DEFAULT_INC = [
  { up_to: 5000, increment: 500 },
  { up_to: 10000, increment: 1000 },
  { up_to: null, increment: 2000 },
];

export const TBCCL_PLAYERS_SEED = [
  { n: "Vaibhav", age: 24, city: "Gorakhpur", bat: "Right-hand Bat", bowl: "Right-arm Fast", role: "All-Rounder", prev: "Gorakhpur Strikers", exp: "5 Seasons", cat: "Marquee", specs: ["All-Rounder", "Batsman", "Bowler", "Fielder"], m: 64, r: 1480, w: 52, fd: 28, hs: "78*", bb: "4/11", tw: "TBCCL Season 2 Winner, Gorakhpur Night Cup 2025", ach: "Player of the Tournament - Gorakhpur Night Cup 2025", bio: "Explosive middle-order hitter and reliable death-overs pacer." },
  { n: "Satyam", age: 22, city: "Lucknow", bat: "Right-hand Bat", bowl: "Right-arm Offbreak", role: "Opening Batter", prev: "Awadh Royals", exp: "4 Seasons", cat: "Batter", specs: ["Batsman", "Fielder"], m: 52, r: 1620, w: 8, fd: 22, hs: "92*", bb: "2/14", tw: "Awadh Floodlight Trophy 2025", ach: "Most Runs - Awadh Floodlight Trophy 2025", bio: "Aggressive powerplay opener known for clearing straight boundaries." },
  { n: "Mayank", age: 25, city: "Agra", bat: "Left-hand Bat", bowl: "Left-arm Orthodox", role: "All-Rounder", prev: "Taj Blazers", exp: "6 Seasons", cat: "All-Rounder", specs: ["All-Rounder", "Batsman", "Bowler"], m: 71, r: 1310, w: 68, fd: 31, hs: "66*", bb: "5/15", tw: "Taj Turf Championship 2024, Agra Circle Cup 2025", ach: "Best All-Rounder - Agra Circle Cup 2025", bio: "Left-arm orthodox spinner who controls middle overs and anchors chases." },
  { n: "Aman Raj", age: 23, city: "Kanpur", bat: "Right-hand Bat", bowl: "Right-arm Medium", role: "Finisher", prev: "Ganga XI", exp: "4 Seasons", cat: "Batter", specs: ["Batsman", "Fielder"], m: 48, r: 1290, w: 6, fd: 19, hs: "84", bb: "1/9", tw: "Kanpur Super 6s 2025", ach: "3x Finalist MVP in Kanpur District Leagues", bio: "Dedicated death-overs finisher with high boundary percentage." },
  { n: "Arpit Raj", age: 21, city: "Noida", bat: "Right-hand Bat", bowl: "Right-arm Fast", role: "Strike Bowler", prev: "NCR Challengers", exp: "3 Seasons", cat: "Bowler", specs: ["Bowler", "Fielder"], m: 39, r: 340, w: 61, fd: 16, hs: "32*", bb: "4/8", tw: "Noida Turf Premier League 2025", ach: "Purple Cap - Noida Turf Premier League 2025", bio: "Skiddy right-arm quick specialist in yorkers and slower cutters." },
  { n: "Amey Raj", age: 24, city: "Gorakhpur", bat: "Left-hand Bat", bowl: "Wicketkeeper", role: "Wicketkeeper", prev: "Purvanchal XI", exp: "5 Seasons", cat: "Wicketkeeper", specs: ["Wicketkeeper", "Batsman", "Fielder"], m: 58, r: 1390, w: 0, fd: 54, hs: "74*", bb: "-", tw: "Purvanchal Champions Trophy 2024", ach: "Best Wicketkeeper - Purvanchal Trophy 2024", bio: "Sharp glovework behind the stumps and dependable No. 3 batter." },
  { n: "Faiz Khan", age: 26, city: "Lucknow", bat: "Right-hand Bat", bowl: "Right-arm Express", role: "Pace All-Rounder", prev: "Nawabs Turf", exp: "6 Seasons", cat: "Marquee", specs: ["All-Rounder", "Bowler", "Batsman"], m: 76, r: 1540, w: 84, fd: 34, hs: "81*", bb: "5/12", tw: "TBCCL Season 1 & 2 Champion, UP Turf Masters 2025", ach: "2x MVP in UP Tennis-Ball Circuit", bio: "Marquee pace all-rounder who swings the new tennis ball both ways." },
  { n: "Pratik", age: 22, city: "Kanpur", bat: "Right-hand Bat", bowl: "Leg-spin", role: "Wrist Spinner", prev: "Kanpur Kings", exp: "3 Seasons", cat: "Bowler", specs: ["Bowler", "Fielder"], m: 41, r: 280, w: 58, fd: 14, hs: "24", bb: "4/10", tw: "Ganga Night Shield 2025", ach: "Best Economy Bowler - Kanpur 2025", bio: "Attacking wrist-spinner thriving under floodlights." },
  { n: "Avinash", age: 25, city: "Agra", bat: "Left-hand Bat", bowl: "Right-arm Medium", role: "Top-order Bat", prev: "Agra Titans", exp: "5 Seasons", cat: "Batter", specs: ["Batsman", "Fielder"], m: 55, r: 1450, w: 11, fd: 21, hs: "88*", bb: "2/18", tw: "Agra Heritage Cup 2024", ach: "Century-maker in District Box Cricket", bio: "Classy left-handed top-order stroke-maker." },
  { n: "Rohit", age: 23, city: "Noida", bat: "Right-hand Bat", bowl: "Right-arm Fast", role: "Death Bowler", prev: "Sector 18 XI", exp: "4 Seasons", cat: "Bowler", specs: ["Bowler", "Fielder"], m: 44, r: 310, w: 63, fd: 18, hs: "29*", bb: "4/13", tw: "NCR Sector Cup 2025", ach: "Death-overs specialist (Economy 5.4)", bio: "Accurate right-arm fast bowler with sharp bouncers." },
  { n: "Pinku", age: 27, city: "Gorakhpur", bat: "Right-hand Bat", bowl: "Right-arm Offbreak", role: "All-Rounder", prev: "Terai Tigers", exp: "7 Seasons", cat: "All-Rounder", specs: ["All-Rounder", "Batsman", "Bowler", "Fielder"], m: 82, r: 1790, w: 74, fd: 41, hs: "79*", bb: "4/16", tw: "Terai Gold Cup 2024, Gorakhpur Premier League 2025", ach: "4x Man of the Series winner", bio: "Veteran tennis-ball campaigner with tactical captaincy experience." },
  { n: "Mukul", age: 21, city: "Lucknow", bat: "Left-hand Bat", bowl: "Left-arm Fast", role: "Left-arm Quick", prev: "Gomti Panthers", exp: "3 Seasons", cat: "Bowler", specs: ["Bowler"], m: 35, r: 195, w: 49, fd: 12, hs: "21*", bb: "4/9", tw: "Gomti Night Bash 2025", ach: "Emerging Pacer Award 2025", bio: "Left-arm angle quick who extracts bounce on turf mats." },
  { n: "Nishant", age: 24, city: "Kanpur", bat: "Right-hand Bat", bowl: "Wicketkeeper", role: "Keeper-Batter", prev: "Doab Warriors", exp: "4 Seasons", cat: "Wicketkeeper", specs: ["Wicketkeeper", "Batsman"], m: 46, r: 1120, w: 0, fd: 47, hs: "69*", bb: "-", tw: "Doab Turf League 2024", ach: "15 Stumpings in 2025 Season", bio: "Agile keeper-batter who excels at reverse-sweeps." },
  { n: "Vishal", age: 25, city: "Noida", bat: "Right-hand Bat", bowl: "Right-arm Medium", role: "Power Hitter", prev: "Yamuna Rockets", exp: "5 Seasons", cat: "Batter", specs: ["Batsman", "All-Rounder"], m: 53, r: 1410, w: 22, fd: 24, hs: "86*", bb: "3/17", tw: "Yamuna Floodlight Cup 2025", ach: "Fastest 50 (14 balls) - Yamuna Cup", bio: "Fearless power hitter who dominates spin." },
];

export async function seedFirestoreIfEmpty(organiserUid: string | null = null): Promise<boolean> {
  const existing = await getDocs(query(collection(firestoreDb, "leagues"), limit(1)));
  if (!existing.empty) return false;

  const now = new Date().toISOString();
  const batch = writeBatch(firestoreDb);

  // League 1: TBCCL Season 3
  batch.set(doc(firestoreDb, "leagues", "1"), {
    id: 1,
    name: "Tennis Ball Circle Cricket League",
    short_code: "TBCCL",
    season: "Season 3",
    logo_url: null,
    location: "Lucknow & Gorakhpur, UP",
    description:
      "Flagship inter-city tennis-ball circle cricket championship featuring 5 franchise cities, 2 icon players per squad at Rs 10,000 minimum reserve, and open ascending live bidding.",
    status: "live",
    num_teams: 5,
    num_players: 14,
    auction_date: "2026-12-14",
    auction_time: "19:30",
    team_purse: 50000,
    base_price: 2000,
    max_squad_size: 5,
    min_squad_size: 4,
    icon_players_per_team: 2,
    min_icon_price: 10000,
    reserve_icon_purse: true,
    icon_selection_mode: "A",
    bid_increments: DEFAULT_INC,
    countdown_seconds: 20,
    accelerated_countdown_seconds: 10,
    auction_format: "Open Ascending Bid",
    organiser_uid: organiserUid,
    auctioneer_uid: null,
    created_at: now,
  });

  const tbcclTeams = [
    ["Gorakhpur", "GKP", "#f2b84b", "Siddharth Pandey"],
    ["Agra", "AGR", "#ef4444", "Karan Chauhan"],
    ["Noida", "NOI", "#22c55e", "Deepak Nagar"],
    ["Kanpur", "KNP", "#3b82f6", "Manish Shukla"],
    ["Lucknow", "LKO", "#f97316", "Harshvardhan Kapoor"],
  ];
  tbcclTeams.forEach(([name, code, color, owner], idx) => {
    const tid = idx + 1;
    batch.set(doc(firestoreDb, "teams", String(tid)), {
      id: tid,
      league_id: 1,
      name,
      short_code: code,
      color,
      logo_url: null,
      owner_name: owner,
      owner_uid: null,
      paddle_number: idx + 1,
      initial_purse: 50000,
      remaining_purse: 50000,
      max_squad_size: 5,
      icon_count: 0,
      created_at: now,
    });
  });

  const tbcclPids: number[] = [];
  TBCCL_PLAYERS_SEED.forEach((p, idx) => {
    const pid = idx + 1;
    tbcclPids.push(pid);
    batch.set(doc(firestoreDb, "players", String(pid)), {
      id: pid,
      league_id: 1,
      player_number: idx + 1,
      full_name: p.n,
      photo_url: null,
      age: p.age,
      city: p.city,
      batting_style: p.bat,
      bowling_style: p.bowl,
      playing_role: p.role,
      specialties: p.specs,
      previous_teams: p.prev,
      experience: p.exp,
      category: p.cat,
      base_price: 2000,
      registration_status: "approved",
      matches_played: p.m,
      total_runs: p.r,
      total_wickets: p.w,
      fielding_dismissals: p.fd,
      highest_score: p.hs,
      best_bowling: p.bb,
      major_tournaments_won: p.tw,
      career_achievements: p.ach,
      career_bio: p.bio,
      auction_status: "pool",
      sold_price: 0,
      team_id: null,
      auction_round: 1,
      created_at: now,
    });
  });

  batch.set(doc(firestoreDb, "auction_sessions", "1"), {
    league_id: 1,
    status: "not_started",
    current_round: 1,
    queue: tbcclPids,
    queue_index: 0,
    current_player_id: tbcclPids[0],
    current_bid: 2000,
    leading_team_id: null,
    countdown_remaining: 20,
    accelerated_mode: false,
    auto_next: true,
    highest_bid_amount: 0,
    highest_bid_player_id: null,
    last_event: null,
    updated_at: now,
  });

  batch.set(doc(firestoreDb, "auction_logs", "1"), {
    id: 1,
    league_id: 1,
    event_type: "READY",
    message: "TBCCL Season 3 auction room initialized on Cloud Firestore with 5 teams and 14 players.",
    created_at: now,
  });

  // League 2: Purvanchal Premier Tennis League
  batch.set(doc(firestoreDb, "leagues", "2"), {
    id: 2,
    name: "Purvanchal Premier Tennis League",
    short_code: "PPTL",
    season: "2026 Edition",
    logo_url: null,
    location: "Varanasi, Uttar Pradesh",
    description: "Under-lights night circle cricket tournament featuring regional franchises and marquee auction format.",
    status: "upcoming",
    num_teams: 4,
    num_players: 6,
    auction_date: "2026-12-27",
    auction_time: "18:30",
    team_purse: 75000,
    base_price: 3000,
    max_squad_size: 6,
    min_squad_size: 5,
    icon_players_per_team: 1,
    min_icon_price: 15000,
    reserve_icon_purse: true,
    icon_selection_mode: "B",
    bid_increments: [
      { up_to: 10000, increment: 1000 },
      { up_to: 25000, increment: 2000 },
      { up_to: null, increment: 3000 },
    ],
    countdown_seconds: 25,
    accelerated_countdown_seconds: 12,
    auction_format: "Marquee + Open Pool",
    organiser_uid: organiserUid,
    auctioneer_uid: null,
    created_at: now,
  });

  const pptlTeams = [
    ["Varanasi Rudras", "VNS", "#f59e0b", "Abhishek Mishra"],
    ["Prayagraj Knights", "PRY", "#06b6d4", "Devendra Tripathi"],
    ["Azamgarh Royals", "AZM", "#ec4899", "Faisal Siddiqui"],
    ["Jaunpur Jaguars", "JNP", "#10b981", "Raghav Dubey"],
  ];
  pptlTeams.forEach(([name, code, color, owner], idx) => {
    const tid = 6 + idx;
    batch.set(doc(firestoreDb, "teams", String(tid)), {
      id: tid,
      league_id: 2,
      name,
      short_code: code,
      color,
      logo_url: null,
      owner_name: owner,
      owner_uid: null,
      paddle_number: idx + 1,
      initial_purse: 75000,
      remaining_purse: 75000,
      max_squad_size: 6,
      icon_count: 0,
      created_at: now,
    });
  });

  const pptlPlayers = [
    ["Shubham Rai", 24, "Varanasi", "All-Rounder", "Marquee"],
    ["Zeeshan Ali", 26, "Azamgarh", "All-Rounder", "All-Rounder"],
    ["Kunal Singh", 22, "Prayagraj", "Wicketkeeper", "Wicketkeeper"],
    ["Deepak Yadav", 25, "Jaunpur", "Power Hitter", "Batter"],
  ] as const;
  pptlPlayers.forEach(([n, age, city, role, cat], idx) => {
    const pid = 15 + idx;
    batch.set(doc(firestoreDb, "players", String(pid)), {
      id: pid,
      league_id: 2,
      player_number: idx + 1,
      full_name: n,
      photo_url: null,
      age,
      city,
      batting_style: "Right-hand Bat",
      bowling_style: "Right-arm Medium",
      playing_role: role,
      specialties: [role],
      previous_teams: "",
      experience: "4 Seasons",
      category: cat,
      base_price: 3000,
      registration_status: "approved",
      matches_played: 32 + idx * 5,
      total_runs: 640 + idx * 120,
      total_wickets: 20 + idx * 4,
      fielding_dismissals: 14,
      highest_score: "68*",
      best_bowling: "3/12",
      major_tournaments_won: `${city} Night Championship`,
      career_achievements: "Regional league standout",
      career_bio: "",
      auction_status: "pool",
      sold_price: 0,
      team_id: null,
      auction_round: 1,
      created_at: now,
    });
  });

  batch.set(doc(firestoreDb, "auction_sessions", "2"), {
    league_id: 2,
    status: "not_started",
    current_round: 1,
    queue: [15, 16, 17, 18],
    queue_index: 0,
    current_player_id: 15,
    current_bid: 3000,
    leading_team_id: null,
    countdown_remaining: 25,
    accelerated_mode: false,
    auto_next: true,
    highest_bid_amount: 0,
    highest_bid_player_id: null,
    last_event: null,
    updated_at: now,
  });

  // League 3: NCR Night Turf Cup (Completed)
  batch.set(doc(firestoreDb, "leagues", "3"), {
    id: 3,
    name: "NCR Night Turf Cup",
    short_code: "NNTC",
    season: "Season 2",
    logo_url: null,
    location: "Gurugram & Noida",
    description: "Completed corporate and club turf tennis-ball cricket auction with full squad settlements.",
    status: "completed",
    num_teams: 4,
    num_players: 6,
    auction_date: "2026-11-30",
    auction_time: "20:00",
    team_purse: 40000,
    base_price: 2000,
    max_squad_size: 4,
    min_squad_size: 3,
    icon_players_per_team: 1,
    min_icon_price: 8000,
    reserve_icon_purse: true,
    icon_selection_mode: "A",
    bid_increments: DEFAULT_INC,
    countdown_seconds: 20,
    accelerated_countdown_seconds: 10,
    auction_format: "Open Ascending Bid",
    organiser_uid: organiserUid,
    auctioneer_uid: null,
    created_at: now,
  });

  const ncrTeams = [
    [10, "Gurugram Gladiators", "GUR", "#eab308", "Vikram Malhotra", 1, 18000, 1],
    [11, "Noida Mavericks", "NMV", "#14b8a6", "Rishabh Bansal", 2, 22500, 1],
    [12, "Faridabad Falcons", "FBD", "#ef4444", "Saurabh Bhatia", 3, 25000, 1],
    [13, "Ghaziabad Giants", "GZB", "#6366f1", "Nitin Tyagi", 4, 24500, 1],
  ] as const;
  ncrTeams.forEach(([tid, name, code, color, owner, pad, rem, ic]) => {
    batch.set(doc(firestoreDb, "teams", String(tid)), {
      id: tid,
      league_id: 3,
      name,
      short_code: code,
      color,
      logo_url: null,
      owner_name: owner,
      owner_uid: null,
      paddle_number: pad,
      initial_purse: 40000,
      remaining_purse: rem,
      max_squad_size: 4,
      icon_count: ic,
      created_at: now,
    });
  });

  const ncrPlayers = [
    [19, 1, "Aryan Sharma", "All-Rounder", "Gurugram", "icon", 14000, 10],
    [20, 2, "Karanveer Gill", "Opening Batter", "Noida", "icon", 11500, 11],
    [21, 3, "Tarun Rawat", "Strike Bowler", "Faridabad", "icon", 9500, 12],
    [22, 4, "Mohit Tomar", "Power Hitter", "Ghaziabad", "icon", 10500, 13],
    [23, 5, "Ritik Chauhan", "Wicketkeeper", "Gurugram", "sold", 8000, 10],
    [24, 6, "Tushar Bhati", "Batter", "Noida", "unsold", 0, null],
  ] as const;
  ncrPlayers.forEach(([pid, pno, name, role, city, st, price, tid]) => {
    batch.set(doc(firestoreDb, "players", String(pid)), {
      id: pid,
      league_id: 3,
      player_number: pno,
      full_name: name,
      photo_url: null,
      age: 24,
      city,
      batting_style: "Right-hand Bat",
      bowling_style: "Right-arm Medium",
      playing_role: role,
      specialties: [role],
      previous_teams: "",
      experience: "4 Seasons",
      category: role,
      base_price: 2000,
      registration_status: "approved",
      matches_played: 42,
      total_runs: 880,
      total_wickets: 34,
      fielding_dismissals: 18,
      highest_score: "72*",
      best_bowling: "4/14",
      major_tournaments_won: "NCR Night Turf Cup",
      career_achievements: "",
      career_bio: "",
      auction_status: st,
      sold_price: price,
      team_id: tid,
      auction_round: 1,
      created_at: now,
    });
  });

  batch.set(doc(firestoreDb, "auction_sessions", "3"), {
    league_id: 3,
    status: "completed",
    current_round: 1,
    queue: [19, 20, 21, 22, 23, 24],
    queue_index: 5,
    current_player_id: 24,
    current_bid: 14000,
    leading_team_id: null,
    countdown_remaining: 0,
    accelerated_mode: false,
    auto_next: true,
    highest_bid_amount: 14000,
    highest_bid_player_id: 19,
    last_event: { kind: "COMPLETE" },
    updated_at: now,
  });

  batch.set(doc(firestoreDb, "auction_logs", "2"), {
    id: 2,
    league_id: 3,
    event_type: "COMPLETE",
    message: "NCR Night Turf Cup Season 2 completed with 5 players placed.",
    created_at: now,
  });

  await batch.commit();
  return true;
}
