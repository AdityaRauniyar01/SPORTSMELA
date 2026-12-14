export function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatRs(amount: number): string {
  return `Rs ${amount.toLocaleString("en-IN")}`;
}

export function roleLabel(role: string): string {
  const map: Record<string, string> = {
    super_admin: "Super Admin",
    league_organiser: "League Organiser",
    auctioneer: "Auctioneer",
    team_owner: "Team Owner",
    spectator: "Spectator",
  };
  return map[role] || role;
}
