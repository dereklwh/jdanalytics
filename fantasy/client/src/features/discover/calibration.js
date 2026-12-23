// The pass rule train_xg.py applied, read from the model card. A card without it gets no verdict.
export function missTest(tolerance) {
  const { points, share } = tolerance ?? {}
  if (points == null || share == null) return null
  return (b) => Math.abs(b.actual - b.predicted) > Math.max(points, share * b.predicted)
}
