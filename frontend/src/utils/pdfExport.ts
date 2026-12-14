import { jsPDF } from "jspdf";
import type { League, Player } from "../types";

export interface AuctionReportPayload {
  league: {
    id: number;
    name: string;
    short_code: string;
    season: string;
    location: string;
    status: string;
    auction_date: string;
  };
  summary: {
    total_players: number;
    sold_count: number;
    unsold_count: number;
    pool_count: number;
    total_spending: number;
    average_price: number;
    highest_price: number;
    highest_player: string | null;
  };
  purchases: Array<{
    player_id: number;
    player_number: number;
    full_name: string;
    playing_role: string;
    city: string;
    base_price: number;
    sold_price: number;
    auction_status: string;
    team_name: string;
    team_short_code: string;
    team_color: string;
  }>;
  team_squads: Array<{
    team_id: number;
    name: string;
    short_code: string;
    color: string;
    owner_name: string;
    initial_purse: number;
    remaining_purse: number;
    total_spent: number;
    icon_count: number;
    squad_count: number;
    max_squad_size: number;
    players: Array<{
      id: number;
      full_name: string;
      playing_role: string;
      auction_status: string;
      sold_price: number;
    }>;
  }>;
  unsold_players: Array<{
    id: number;
    player_number: number;
    full_name: string;
    playing_role: string;
    base_price: number;
  }>;
  activity_log: Array<{
    id: number;
    event_type: string;
    message: string;
    created_at: string;
  }>;
}

export function downloadPlayerResumePdf(player: Player, league?: League | null): void {
  const doc = new jsPDF();

  // Header
  doc.setFillColor(7, 15, 51);
  doc.rect(0, 0, 210, 34, "F");
  doc.setFillColor(242, 184, 75);
  doc.rect(0, 34, 210, 2.2, "F");

  doc.setTextColor(242, 184, 75);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("SPORTSMELA  |  PLAYER CAREER RESUME", 14, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text(player.full_name.toUpperCase(), 14, 22);

  doc.setTextColor(198, 210, 243);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const leagueText = league ? `${league.name} (${league.season})` : "Registered League Player";
  doc.text(`Player #${player.player_number}  |  ${leagueText}  |  ${player.playing_role}`, 14, 29);

  // Profile
  let y = 46;
  doc.setTextColor(7, 15, 51);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("CRICKET CREDENTIALS & AUCTION PROFILE", 14, y);
  y += 7;

  const specs = player.specialties?.length ? player.specialties.join(", ") : player.playing_role;
  const rows: Array<[string, string]> = [
    ["Specialties / Roles", specs],
    ["Category", player.category || player.playing_role],
    ["Age / City", `${player.age ?? "-"} yrs  |  ${player.city || "India"}`],
    ["Batting Style", player.batting_style || "-"],
    ["Bowling Style", player.bowling_style || "-"],
    ["Experience", player.experience || "-"],
    ["Previous Teams", player.previous_teams || "None listed"],
    ["Base Price", `Rs ${player.base_price.toLocaleString("en-IN")}`],
    [
      "Auction Status",
      player.team_name && (player.auction_status === "sold" || player.auction_status === "icon")
        ? `${player.auction_status.toUpperCase()} to ${player.team_name} (Rs ${player.sold_price.toLocaleString("en-IN")})`
        : player.auction_status.toUpperCase(),
    ],
  ];

  doc.setFontSize(9.5);
  for (const [k, v] of rows) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(90, 100, 120);
    doc.text(k, 14, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(v, 130);
    doc.text(wrapped, 58, y);
    y += Math.max(6, wrapped.length * 5);
  }

  y += 4;
  doc.setTextColor(7, 15, 51);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("CAREER STATISTICS", 14, y);
  y += 4;

  const boxes: Array<[string, string]> = [
    ["MATCHES", String(player.matches_played)],
    ["TOTAL RUNS", String(player.total_runs)],
    ["WICKETS", String(player.total_wickets)],
    ["CATCHES/ST", String(player.fielding_dismissals)],
    ["HIGH SCORE", player.highest_score || "-"],
    ["BEST BOWL", player.best_bowling || "-"],
  ];
  boxes.forEach(([lbl, val], idx) => {
    const bx = 14 + idx * 30.5;
    doc.setFillColor(243, 245, 249);
    doc.setDrawColor(216, 221, 232);
    doc.rect(bx, y, 29.5, 18, "FD");
    doc.setFontSize(7);
    doc.setTextColor(90, 100, 120);
    doc.text(lbl, bx + 2, y + 5.5);
    doc.setFontSize(12);
    doc.setTextColor(7, 15, 51);
    doc.text(val, bx + 2, y + 13.5);
  });

  y += 26;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(7, 15, 51);
  doc.text("MAJOR TOURNAMENTS WON", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  const tourneys = (player.major_tournaments_won || "").trim();
  if (tourneys) {
    for (const line of tourneys.replace(/;/g, "\n").split("\n").filter((x) => x.trim())) {
      const wrapped = doc.splitTextToSize(`• ${line.trim()}`, 180);
      doc.text(wrapped, 16, y);
      y += wrapped.length * 5.5;
    }
  } else {
    doc.text("No major tournament titles listed yet.", 14, y);
    y += 6;
  }

  y += 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(7, 15, 51);
  doc.text("CAREER HIGHLIGHTS, AWARDS & BIO", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  const bioLines = [player.career_achievements, player.career_bio].filter(Boolean).join("\n\n");
  const wrappedBio = doc.splitTextToSize(
    bioLines || "Active tennis-ball circuit cricketer registered on Sportsmela.",
    180
  );
  doc.text(wrappedBio, 14, y);

  doc.setFontSize(8);
  doc.setTextColor(120, 130, 150);
  doc.text("Generated by Sportsmela - Firebase Cloud Platform", 105, 286, { align: "center" });

  const slug = player.full_name.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "player";
  doc.save(`${slug}_career_resume.pdf`);
}

export function downloadLeagueReportCsv(report: AuctionReportPayload): void {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows: string[][] = [
    ["SPORTSMELA OFFICIAL AUCTION REPORT"],
    ["League", report.league.name, "Season", report.league.season, "Location", report.league.location],
    [
      "Sold",
      String(report.summary.sold_count),
      "Unsold",
      String(report.summary.unsold_count),
      "Total Spend (Rs)",
      String(report.summary.total_spending),
      "Avg Price (Rs)",
      String(report.summary.average_price),
    ],
    [],
    ["No.", "Player", "Role", "Team", "Status", "Base Price (Rs)", "Sold Price (Rs)"],
    ...report.purchases.map((p) => [
      String(p.player_number),
      p.full_name,
      p.playing_role,
      p.team_name,
      p.auction_status.toUpperCase(),
      String(p.base_price),
      String(p.sold_price),
    ]),
  ];
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${report.league.short_code.toLowerCase()}_auction_report.csv`;
  a.click();
}

export function downloadLeagueReportPdf(report: AuctionReportPayload): void {
  const doc = new jsPDF();
  doc.setFillColor(11, 26, 85);
  doc.rect(0, 0, 210, 28, "F");
  doc.setTextColor(242, 184, 75);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("SPORTSMELA  |  OFFICIAL AUCTION REPORT", 12, 12);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${report.league.name} (${report.league.season}) - ${report.league.location}`, 12, 21);

  let y = 38;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Auction Summary", 12, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `Sold: ${report.summary.sold_count}  |  Unsold: ${report.summary.unsold_count}  |  Total Spend: Rs ${report.summary.total_spending.toLocaleString("en-IN")}  |  Avg Price: Rs ${report.summary.average_price.toLocaleString("en-IN")}`,
    12,
    y
  );
  y += 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Team Purse & Squad Summary", 12, y);
  y += 6;
  doc.setFontSize(9);
  for (const t of report.team_squads) {
    doc.setFont("helvetica", "bold");
    doc.text(`${t.name} (${t.short_code})`, 12, y);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Squad ${t.squad_count}/${t.max_squad_size}  |  Icons ${t.icon_count}  |  Spent Rs ${t.total_spent.toLocaleString("en-IN")}  |  Remaining Rs ${t.remaining_purse.toLocaleString("en-IN")}`,
      68,
      y
    );
    y += 5.5;
  }

  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Purchased Players", 12, y);
  y += 6;
  doc.setFontSize(9);
  for (const p of report.purchases) {
    if (y > 275) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.text(`#${p.player_number} ${p.full_name}`, 12, y);
    doc.setFont("helvetica", "normal");
    doc.text(
      `${p.team_name}  |  ${p.auction_status.toUpperCase()}  |  Rs ${p.sold_price.toLocaleString("en-IN")}`,
      82,
      y
    );
    y += 5.5;
  }

  doc.save(`${report.league.short_code.toLowerCase()}_auction_report.pdf`);
}
