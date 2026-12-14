import json
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import AuctionLog, AuctionSession, Bid, League, Player, Team, User, UserRole
from app.models.league import DEFAULT_BID_INCREMENTS


CAREER_PROFILES = {
    "Vaibhav": (["All-Rounder", "Batsman", "Bowler", "Fielder"], 64, 1480, 52, 28, "78*", "4/11", "TBCCL Season 2 Winner, Gorakhpur Night Cup 2025", "Player of the Tournament - Gorakhpur Night Cup 2025", "Explosive middle-order hitter and reliable death-overs pacer."),
    "Satyam": (["Batsman", "Fielder"], 52, 1620, 8, 22, "92*", "2/14", "Awadh Floodlight Trophy 2025", "Most Runs - Awadh Floodlight Trophy 2025", "Aggressive powerplay opener known for clearing straight boundaries."),
    "Mayank": (["All-Rounder", "Batsman", "Bowler"], 71, 1310, 68, 31, "66*", "5/15", "Taj Turf Championship 2024, Agra Circle Cup 2025", "Best All-Rounder - Agra Circle Cup 2025", "Left-arm orthodox spinner who controls middle overs and anchors chases."),
    "Aman Raj": (["Batsman", "Fielder"], 48, 1290, 6, 19, "84", "1/9", "Kanpur Super 6s 2025", "3x Finalist MVP in Kanpur District Leagues", "Dedicated death-overs finisher with high boundary percentage."),
    "Arpit Raj": (["Bowler", "Fielder"], 39, 340, 61, 16, "32*", "4/8", "Noida Turf Premier League 2025", "Purple Cap - Noida Turf Premier League 2025", "Skiddy right-arm quick specialist in yorkers and slower cutters."),
    "Amey Raj": (["Wicketkeeper", "Batsman", "Fielder"], 58, 1390, 0, 54, "74*", "-", "Purvanchal Champions Trophy 2024", "Best Wicketkeeper - Purvanchal Trophy 2024", "Sharp glovework behind the stumps and dependable No. 3 batter."),
    "Faiz Khan": (["All-Rounder", "Bowler", "Batsman"], 76, 1540, 84, 34, "81*", "5/12", "TBCCL Season 1 & 2 Champion, UP Turf Masters 2025", "2x MVP in UP Tennis-Ball Circuit", "Marquee pace all-rounder who swings the new tennis ball both ways."),
    "Pratik": (["Bowler", "Fielder"], 41, 280, 58, 14, "24", "4/10", "Ganga Night Shield 2025", "Best Economy Bowler - Kanpur 2025", "Attacking wrist-spinner thriving under floodlights."),
    "Avinash": (["Batsman", "Fielder"], 55, 1450, 11, 21, "88*", "2/18", "Agra Heritage Cup 2024", "Century-maker in District Box Cricket", "Classy left-handed top-order stroke-maker."),
    "Rohit": (["Bowler", "Fielder"], 44, 310, 63, 18, "29*", "4/13", "NCR Sector Cup 2025", "Death-overs specialist (Economy 5.4)", "Accurate right-arm fast bowler with sharp bouncers."),
    "Pinku": (["All-Rounder", "Batsman", "Bowler", "Fielder"], 82, 1790, 74, 41, "79*", "4/16", "Terai Gold Cup 2024, Gorakhpur Premier League 2025", "4x Man of the Series winner", "Veteran tennis-ball campaigner with tactical captaincy experience."),
    "Mukul": (["Bowler"], 35, 195, 49, 12, "21*", "4/9", "Gomti Night Bash 2025", "Emerging Pacer Award 2025", "Left-arm angle quick who extracts bounce on turf mats."),
    "Nishant": (["Wicketkeeper", "Batsman"], 46, 1120, 0, 47, "69*", "-", "Doab Turf League 2024", "15 Stumpings in 2025 Season", "Agile keeper-batter who excels at reverse-sweeps."),
    "Vishal": (["Batsman", "All-Rounder"], 53, 1410, 22, 24, "86*", "3/17", "Yamuna Floodlight Cup 2025", "Fastest 50 (14 balls) - Yamuna Cup", "Fearless power hitter who dominates spin."),
}


def backfill_player_career_stats(db: Session) -> None:
    """Populate career credentials on existing seeded players that have zero stats."""
    players = db.scalars(select(Player)).all()
    changed = False
    for p in players:
        if p.matches_played == 0 and not p.major_tournaments_won:
            prof = CAREER_PROFILES.get(p.full_name)
            if prof:
                specs, m, r, w, fd, hs, bb, tourneys, ach, bio = prof
                p.specialties_json = json.dumps(specs)
                p.matches_played = m
                p.total_runs = r
                p.total_wickets = w
                p.fielding_dismissals = fd
                p.highest_score = hs
                p.best_bowling = bb
                p.major_tournaments_won = tourneys
                p.career_achievements = ach
                p.career_bio = bio
            else:
                p.specialties_json = json.dumps([p.playing_role or "All-Rounder"])
                p.matches_played = 25 + (p.player_number * 3)
                p.total_runs = 420 + (p.player_number * 45)
                p.total_wickets = 14 + (p.player_number * 2)
                p.fielding_dismissals = 10 + p.player_number
                p.highest_score = "58*"
                p.best_bowling = "3/14"
                p.major_tournaments_won = f"{p.city or 'Regional'} Turf Championship"
                p.career_achievements = "Consistent district-level performer"
                p.career_bio = f"Experienced {p.playing_role.lower()} competing in regional tennis-ball leagues."
            changed = True
    if changed:
        db.commit()


def seed_demo_data(db: Session) -> None:
    """Seed Sportsmela with role accounts, TBCCL Season 3, an upcoming league, and a completed league."""
    if db.scalar(select(User.id).limit(1)) is not None:
        return

    # 1. Demo users across all 5 roles
    super_admin = User(
        full_name="Rajeshwar Singh",
        email="admin@sportsmela.in",
        password_hash=hash_password("Admin@123"),
        role=UserRole.SUPER_ADMIN.value,
    )
    organiser = User(
        full_name="Anurag Tiwari",
        email="organiser@sportsmela.in",
        password_hash=hash_password("Organiser@123"),
        role=UserRole.LEAGUE_ORGANISER.value,
    )
    auctioneer = User(
        full_name="Vikramaditya Joshi",
        email="auctioneer@sportsmela.in",
        password_hash=hash_password("Auctioneer@123"),
        role=UserRole.AUCTIONEER.value,
    )
    team_owner = User(
        full_name="Siddharth Pandey",
        email="owner@sportsmela.in",
        password_hash=hash_password("Owner@123"),
        role=UserRole.TEAM_OWNER.value,
    )
    spectator = User(
        full_name="Rohan Verma",
        email="spectator@sportsmela.in",
        password_hash=hash_password("Spectator@123"),
        role=UserRole.SPECTATOR.value,
    )
    db.add_all([super_admin, organiser, auctioneer, team_owner, spectator])
    db.flush()

    # 2. Flagship Demo League: TBCCL Season 3 (exact reference rules, ready for live auction)
    tbccl = League(
        name="Tennis Ball Circle Cricket League",
        short_code="TBCCL",
        season="Season 3",
        location="Lucknow & Gorakhpur, UP",
        description=(
            "Flagship inter-city tennis-ball circle cricket championship featuring 5 franchise cities, "
            "2 icon players per squad at Rs 10,000 minimum reserve, and open ascending live bidding."
        ),
        status="live",
        num_teams=5,
        num_players=14,
        auction_date="2026-12-14",
        auction_time="19:30",
        team_purse=50000,
        base_price=2000,
        max_squad_size=5,
        min_squad_size=4,
        icon_players_per_team=2,
        min_icon_price=10000,
        reserve_icon_purse=True,
        icon_selection_mode="A",
        bid_increments_json=json.dumps(DEFAULT_BID_INCREMENTS),
        countdown_seconds=20,
        accelerated_countdown_seconds=10,
        auction_format="Open Ascending Bid",
        organiser_id=organiser.id,
        auctioneer_id=auctioneer.id,
    )
    db.add(tbccl)
    db.flush()

    tbccl_teams_spec = [
        ("Gorakhpur", "GKP", "#f2b84b", "Siddharth Pandey", team_owner.id),
        ("Agra", "AGR", "#ef4444", "Karan Chauhan", None),
        ("Noida", "NOI", "#22c55e", "Deepak Nagar", None),
        ("Kanpur", "KNP", "#3b82f6", "Manish Shukla", None),
        ("Lucknow", "LKO", "#f97316", "Harshvardhan Kapoor", None),
    ]
    tbccl_teams: list[Team] = []
    for idx, (name, code, color, owner_name, owner_uid) in enumerate(tbccl_teams_spec, start=1):
        t = Team(
            league_id=tbccl.id,
            name=name,
            short_code=code,
            color=color,
            owner_name=owner_name,
            owner_user_id=owner_uid,
            paddle_number=idx,
            initial_purse=50000,
            remaining_purse=50000,
            max_squad_size=5,
            icon_count=0,
        )
        tbccl_teams.append(t)
    db.add_all(tbccl_teams)
    db.flush()

    tbccl_players_spec = [
        ("Vaibhav", 24, "Gorakhpur", "Right-hand Bat", "Right-arm Fast", "All-Rounder", "Gorakhpur Strikers", "5 Seasons", "Marquee"),
        ("Satyam", 22, "Lucknow", "Right-hand Bat", "Right-arm Offbreak", "Opening Batter", "Awadh Royals", "4 Seasons", "Batter"),
        ("Mayank", 25, "Agra", "Left-hand Bat", "Left-arm Orthodox", "All-Rounder", "Taj Blazers", "6 Seasons", "All-Rounder"),
        ("Aman Raj", 23, "Kanpur", "Right-hand Bat", "Right-arm Medium", "Finisher", "Ganga XI", "4 Seasons", "Batter"),
        ("Arpit Raj", 21, "Noida", "Right-hand Bat", "Right-arm Fast", "Strike Bowler", "NCR Challengers", "3 Seasons", "Bowler"),
        ("Amey Raj", 24, "Gorakhpur", "Left-hand Bat", "Wicketkeeper", "Wicketkeeper", "Purvanchal XI", "5 Seasons", "Wicketkeeper"),
        ("Faiz Khan", 26, "Lucknow", "Right-hand Bat", "Right-arm Express", "Pace All-Rounder", "Nawabs Turf", "6 Seasons", "Marquee"),
        ("Pratik", 22, "Kanpur", "Right-hand Bat", "Leg-spin", "Wrist Spinner", "Kanpur Kings", "3 Seasons", "Bowler"),
        ("Avinash", 25, "Agra", "Left-hand Bat", "Right-arm Medium", "Top-order Bat", "Agra Titans", "5 Seasons", "Batter"),
        ("Rohit", 23, "Noida", "Right-hand Bat", "Right-arm Fast", "Death Bowler", "Sector 18 XI", "4 Seasons", "Bowler"),
        ("Pinku", 27, "Gorakhpur", "Right-hand Bat", "Right-arm Offbreak", "All-Rounder", "Terai Tigers", "7 Seasons", "All-Rounder"),
        ("Mukul", 21, "Lucknow", "Left-hand Bat", "Left-arm Fast", "Left-arm Quick", "Gomti Panthers", "3 Seasons", "Bowler"),
        ("Nishant", 24, "Kanpur", "Right-hand Bat", "Wicketkeeper", "Keeper-Batter", "Doab Warriors", "4 Seasons", "Wicketkeeper"),
        ("Vishal", 25, "Noida", "Right-hand Bat", "Right-arm Medium", "Power Hitter", "Yamuna Rockets", "5 Seasons", "Batter"),
    ]
    tbccl_players: list[Player] = []
    for idx, (name, age, city, bat, bowl, role, prev, exp, cat) in enumerate(tbccl_players_spec, start=1):
        prof = CAREER_PROFILES[name]
        p = Player(
            league_id=tbccl.id,
            player_number=idx,
            full_name=name,
            age=age,
            city=city,
            batting_style=bat,
            bowling_style=bowl,
            playing_role=role,
            specialties_json=json.dumps(prof[0]),
            previous_teams=prev,
            experience=exp,
            category=cat,
            base_price=2000,
            registration_status="approved",
            matches_played=prof[1],
            total_runs=prof[2],
            total_wickets=prof[3],
            fielding_dismissals=prof[4],
            highest_score=prof[5],
            best_bowling=prof[6],
            major_tournaments_won=prof[7],
            career_achievements=prof[8],
            career_bio=prof[9],
            auction_status="pool",
        )
        tbccl_players.append(p)
    db.add_all(tbccl_players)
    db.flush()

    tbccl_session = AuctionSession(
        league_id=tbccl.id,
        status="not_started",
        current_round=1,
        queue_json=json.dumps([p.id for p in tbccl_players]),
        queue_index=0,
        current_player_id=tbccl_players[0].id,
        current_bid=2000,
        leading_team_id=None,
        countdown_remaining=20,
        accelerated_mode=False,
        auto_next=True,
    )
    db.add(tbccl_session)
    db.add(
        AuctionLog(
            league_id=tbccl.id,
            event_type="READY",
            message="TBCCL Season 3 auction room initialized with 5 teams and 14 registered players.",
        )
    )

    # 3. Upcoming League: Purvanchal Premier Tennis League
    pptl = League(
        name="Purvanchal Premier Tennis League",
        short_code="PPTL",
        season="2026 Edition",
        location="Varanasi, Uttar Pradesh",
        description="Under-lights night circle cricket tournament featuring 6 regional franchises and marquee auction format.",
        status="upcoming",
        num_teams=6,
        num_players=18,
        auction_date="2026-12-27",
        auction_time="18:30",
        team_purse=75000,
        base_price=3000,
        max_squad_size=6,
        min_squad_size=5,
        icon_players_per_team=1,
        min_icon_price=15000,
        reserve_icon_purse=True,
        icon_selection_mode="B",
        bid_increments_json=json.dumps(
            [
                {"up_to": 10000, "increment": 1000},
                {"up_to": 25000, "increment": 2000},
                {"up_to": None, "increment": 3000},
            ]
        ),
        countdown_seconds=25,
        accelerated_countdown_seconds=12,
        auction_format="Marquee + Open Pool",
        organiser_id=organiser.id,
        auctioneer_id=auctioneer.id,
    )
    db.add(pptl)
    db.flush()

    pptl_teams_spec = [
        ("Varanasi Rudras", "VNS", "#f59e0b", "Abhishek Mishra"),
        ("Prayagraj Knights", "PRY", "#06b6d4", "Devendra Tripathi"),
        ("Azamgarh Royals", "AZM", "#ec4899", "Faisal Siddiqui"),
        ("Jaunpur Jaguars", "JNP", "#10b981", "Raghav Dubey"),
    ]
    for idx, (name, code, color, owner) in enumerate(pptl_teams_spec, start=1):
        db.add(
            Team(
                league_id=pptl.id,
                name=name,
                short_code=code,
                color=color,
                owner_name=owner,
                paddle_number=idx,
                initial_purse=75000,
                remaining_purse=75000,
                max_squad_size=6,
            )
        )

    pptl_players = [
        ("Shubham Rai", 24, "Varanasi", "Right-hand Bat", "Right-arm Fast", "All-Rounder", "Marquee"),
        ("Zeeshan Ali", 26, "Azamgarh", "Left-hand Bat", "Left-arm Spin", "All-Rounder", "All-Rounder"),
        ("Kunal Singh", 22, "Prayagraj", "Right-hand Bat", "Wicketkeeper", "Wicketkeeper", "Wicketkeeper"),
        ("Deepak Yadav", 25, "Jaunpur", "Right-hand Bat", "Right-arm Medium", "Power Hitter", "Batter"),
        ("Harsh Tiwari", 23, "Varanasi", "Left-hand Bat", "Left-arm Fast", "Strike Bowler", "Bowler"),
        ("Ankit Maurya", 21, "Prayagraj", "Right-hand Bat", "Leg-spin", "Spinner", "Bowler"),
    ]
    pptl_player_rows = []
    for idx, (name, age, city, bat, bowl, role, cat) in enumerate(pptl_players, start=1):
        p = Player(
            league_id=pptl.id,
            player_number=idx,
            full_name=name,
            age=age,
            city=city,
            batting_style=bat,
            bowling_style=bowl,
            playing_role=role,
            specialties_json=json.dumps([role]),
            experience="4 Seasons",
            category=cat,
            base_price=3000,
            registration_status="approved",
            auction_status="pool",
        )
        pptl_player_rows.append(p)
    db.add_all(pptl_player_rows)
    db.flush()

    db.add(
        AuctionSession(
            league_id=pptl.id,
            status="not_started",
            current_round=1,
            queue_json=json.dumps([p.id for p in pptl_player_rows]),
            queue_index=0,
            current_player_id=pptl_player_rows[0].id,
            current_bid=3000,
            countdown_remaining=25,
        )
    )

    # 4. Recently Completed League: NCR Night Turf Cup Season 2 (full auction results)
    ncr = League(
        name="NCR Night Turf Cup",
        short_code="NNTC",
        season="Season 2",
        location="Gurugram & Noida",
        description="Completed corporate and club turf tennis-ball cricket auction with full squad settlements.",
        status="completed",
        num_teams=4,
        num_players=10,
        auction_date="2026-11-30",
        auction_time="20:00",
        team_purse=40000,
        base_price=2000,
        max_squad_size=4,
        min_squad_size=3,
        icon_players_per_team=1,
        min_icon_price=8000,
        reserve_icon_purse=True,
        icon_selection_mode="A",
        bid_increments_json=json.dumps(DEFAULT_BID_INCREMENTS),
        countdown_seconds=20,
        accelerated_countdown_seconds=10,
        auction_format="Open Ascending Bid",
        organiser_id=organiser.id,
        auctioneer_id=auctioneer.id,
    )
    db.add(ncr)
    db.flush()

    ncr_teams_data = [
        ("Gurugram Gladiators", "GUR", "#eab308", "Vikram Malhotra", 1, 18000, 1),
        ("Noida Mavericks", "NMV", "#14b8a6", "Rishabh Bansal", 2, 22500, 1),
        ("Faridabad Falcons", "FBD", "#ef4444", "Saurabh Bhatia", 3, 25000, 1),
        ("Ghaziabad Giants", "GZB", "#6366f1", "Nitin Tyagi", 4, 24500, 1),
    ]
    ncr_teams = []
    for name, code, color, owner, pad, rem, ic in ncr_teams_data:
        t = Team(
            league_id=ncr.id,
            name=name,
            short_code=code,
            color=color,
            owner_name=owner,
            paddle_number=pad,
            initial_purse=40000,
            remaining_purse=rem,
            max_squad_size=4,
            icon_count=ic,
        )
        ncr_teams.append(t)
    db.add_all(ncr_teams)
    db.flush()

    ncr_players_data = [
        ("Aryan Sharma", "All-Rounder", "Gurugram", "icon", 14000, ncr_teams[0].id),
        ("Karanveer Gill", "Opening Batter", "Noida", "icon", 11500, ncr_teams[1].id),
        ("Tarun Rawat", "Strike Bowler", "Faridabad", "icon", 9500, ncr_teams[2].id),
        ("Mohit Tomar", "Power Hitter", "Ghaziabad", "icon", 10500, ncr_teams[3].id),
        ("Ritik Chauhan", "Wicketkeeper", "Gurugram", "sold", 8000, ncr_teams[0].id),
        ("Sameer Qureshi", "Leg-spin", "Noida", "sold", 6000, ncr_teams[1].id),
        ("Gaurav Sehrawat", "All-Rounder", "Faridabad", "sold", 5500, ncr_teams[2].id),
        ("Yashpal Negi", "Death Bowler", "Ghaziabad", "sold", 5000, ncr_teams[3].id),
        ("Tushar Bhati", "Batter", "Noida", "unsold", 0, None),
        ("Chirag Arora", "Bowler", "Gurugram", "unsold", 0, None),
    ]
    ncr_players = []
    for idx, (name, role, city, st, price, tid) in enumerate(ncr_players_data, start=1):
        p = Player(
            league_id=ncr.id,
            player_number=idx,
            full_name=name,
            age=23 + (idx % 4),
            city=city,
            playing_role=role,
            specialties_json=json.dumps([role]),
            experience="4 Seasons",
            category=role,
            base_price=2000,
            registration_status="approved",
            auction_status=st,
            sold_price=price,
            team_id=tid,
            auction_round=1,
        )
        ncr_players.append(p)
    db.add_all(ncr_players)
    db.flush()

    for p in ncr_players:
        if p.team_id:
            db.add(
                Bid(
                    league_id=ncr.id,
                    player_id=p.id,
                    team_id=p.team_id,
                    round_number=1,
                    amount=p.sold_price,
                )
            )
            db.add(
                AuctionLog(
                    league_id=ncr.id,
                    event_type="SOLD",
                    message=f"SOLD {p.full_name} for Rs {p.sold_price:,}",
                )
            )

    db.add(
        AuctionSession(
            league_id=ncr.id,
            status="completed",
            current_round=1,
            queue_json=json.dumps([p.id for p in ncr_players]),
            queue_index=len(ncr_players) - 1,
            current_player_id=ncr_players[-1].id,
            current_bid=14000,
            countdown_remaining=0,
            highest_bid_amount=14000,
            highest_bid_player_id=ncr_players[0].id,
            last_event_json=json.dumps({"kind": "COMPLETE"}),
        )
    )
    db.commit()
    backfill_player_career_stats(db)
