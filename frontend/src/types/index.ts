export type UserRole =
  | "super_admin"
  | "league_organiser"
  | "auctioneer"
  | "team_owner"
  | "spectator";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface BidIncrementRule {
  up_to: number | null;
  increment: number;
}

export interface League {
  id: number;
  name: string;
  short_code: string;
  season: string;
  logo_url: string | null;
  location: string;
  description: string;
  status: "draft" | "upcoming" | "live" | "completed";
  num_teams: number;
  num_players: number;
  auction_date: string;
  auction_time: string;
  team_purse: number;
  base_price: number;
  max_squad_size: number;
  min_squad_size: number;
  icon_players_per_team: number;
  min_icon_price: number;
  reserve_icon_purse: boolean;
  icon_selection_mode: "A" | "B";
  bid_increments: BidIncrementRule[];
  countdown_seconds: number;
  accelerated_countdown_seconds: number;
  auction_format: string;
  organiser_id: number | null;
  auctioneer_id: number | null;
  team_count: number;
  player_count: number;
  sold_count: number;
  created_at: string;
}

export interface Team {
  id: number;
  league_id: number;
  name: string;
  short_code: string;
  color: string;
  logo_url: string | null;
  owner_name: string;
  owner_user_id: number | null;
  paddle_number: number;
  initial_purse: number;
  remaining_purse: number;
  max_squad_size: number;
  icon_count: number;
  squad_count: number;
  total_spent: number;
  icon_reserve_held: number;
  max_bid_allowed: number;
  created_at: string;
}

export interface Player {
  id: number;
  league_id: number;
  player_number: number;
  full_name: string;
  photo_url: string | null;
  age: number | null;
  city: string;
  batting_style: string;
  bowling_style: string;
  playing_role: string;
  specialties: string[];
  previous_teams: string;
  experience: string;
  category: string;
  base_price: number;
  registration_status: string;
  matches_played: number;
  total_runs: number;
  total_wickets: number;
  fielding_dismissals: number;
  highest_score: string;
  best_bowling: string;
  major_tournaments_won: string;
  career_achievements: string;
  career_bio: string;
  auction_status: "pool" | "live" | "sold" | "icon" | "unsold";
  sold_price: number;
  team_id: number | null;
  team_name: string | null;
  team_short_code: string | null;
  team_color: string | null;
  auction_round: number;
  created_at: string;
}

export interface AuctionTeamRow {
  id: number;
  name: string;
  short_code: string;
  color: string;
  logo_url: string | null;
  owner_name: string;
  paddle_number: number;
  initial_purse: number;
  remaining_purse: number;
  max_squad_size: number;
  squad_count: number;
  icon_count: number;
  icon_reserve_held: number;
  max_bid_allowed: number;
  eligible: boolean;
  is_leading: boolean;
  squad: Array<{
    id: number;
    player_number: number;
    full_name: string;
    photo_url: string | null;
    playing_role: string;
    auction_status: string;
    sold_price: number;
  }>;
}

export interface AuctionSnapshot {
  league: {
    id: number;
    name: string;
    short_code: string;
    season: string;
    logo_url: string | null;
    location: string;
    status: string;
    team_purse: number;
    base_price: number;
    max_squad_size: number;
    min_squad_size: number;
    icon_players_per_team: number;
    min_icon_price: number;
    reserve_icon_purse: boolean;
    icon_selection_mode: "A" | "B";
    countdown_seconds: number;
    accelerated_countdown_seconds: number;
    bid_increments: BidIncrementRule[];
  };
  session: {
    status: "not_started" | "live" | "paused" | "between_players" | "completed";
    current_round: number;
    queue: number[];
    queue_index: number;
    queue_length: number;
    current_player_id: number | null;
    current_bid: number;
    next_bid: number;
    leading_team: {
      id: number;
      name: string;
      short_code: string;
      color: string;
      paddle_number: number;
      remaining_purse: number;
    } | null;
    countdown_remaining: number;
    countdown_total: number;
    accelerated_mode: boolean;
    auto_next: boolean;
    highest_bid_amount: number;
    highest_cap: number;
    pool_remaining: number;
    unsold_count: number;
    sold_count: number;
    total_spent: number;
    last_event: {
      kind: "SOLD" | "UNSOLD" | "COMPLETE";
      player_id?: number;
      player_name?: string;
      player_photo?: string | null;
      player_number?: number;
      team_id?: number;
      team_name?: string;
      team_short_code?: string;
      team_color?: string;
      price?: number;
      base_multiple?: number;
      is_record?: boolean;
    } | null;
  };
  current_player: {
    id: number;
    player_number: number;
    full_name: string;
    photo_url: string | null;
    age: number | null;
    city: string;
    batting_style: string;
    bowling_style: string;
    playing_role: string;
    specialties: string[];
    previous_teams: string;
    experience: string;
    category: string;
    base_price: number;
    matches_played: number;
    total_runs: number;
    total_wickets: number;
    fielding_dismissals: number;
    highest_score: string;
    best_bowling: string;
    major_tournaments_won: string;
    auction_status: string;
  } | null;
  teams: AuctionTeamRow[];
  bid_ladder: Array<{
    id: number;
    team_id: number;
    team_name: string;
    team_short_code: string;
    team_color: string;
    amount: number;
    created_at: string;
  }>;
  order_of_play: Array<{
    id: number;
    player_number: number;
    full_name: string;
    playing_role: string;
    specialties: string[];
    matches_played: number;
    total_runs: number;
    total_wickets: number;
    base_price: number;
    auction_status: string;
    sold_price: number;
    team_short_code: string | null;
    team_color: string | null;
    is_current: boolean;
  }>;
  logs: Array<{
    id: number;
    event_type: string;
    message: string;
    created_at: string;
  }>;
  top_buys: Array<{
    id: number;
    full_name: string;
    sold_price: number;
    auction_status: string;
    team_name: string;
    team_short_code: string;
    team_color: string;
  }>;
}
