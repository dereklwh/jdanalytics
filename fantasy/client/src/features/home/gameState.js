export const isLive = (game) => ['LIVE', 'CRIT'].includes(game.state)
export const isFinal = (game) => ['OFF', 'FINAL'].includes(game.state)
