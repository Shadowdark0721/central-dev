export const CARD_RANKS = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
] as const;

export const CARD_SUITS = ["Picas", "Corazones", "Diamantes", "Treboles"] as const;

export interface Card {
  rank: number;
  suit: number;
}

export function drawCard(): Card {
  return {
    rank: 1 + Math.floor(Math.random() * 13),
    suit: Math.floor(Math.random() * 4),
  };
}

export function cardLabel(card: Card): string {
  return `${CARD_RANKS[card.rank - 1]} de ${CARD_SUITS[card.suit]}`;
}

export function handLabel(cards: Card[]): string {
  return cards.map(cardLabel).join(", ");
}

export function handValue(cards: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 1) {
      aces += 1;
      total += 11;
    } else {
      total += Math.min(10, card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

export function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards) === 21;
}
