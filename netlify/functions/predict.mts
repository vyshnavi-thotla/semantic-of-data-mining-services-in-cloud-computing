// The model is written by scripts/build_web_model.py during the build.
import forest from '../model/forest.mjs'

type Patient = Record<string, unknown>

function readValues(patient: Patient): { values: number[] } | { error: string } {
  const values: number[] = []
  for (const name of forest.features) {
    const value = patient[name]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return { error: `${name} must be a number that is 0 or more.` }
    }
    // scikit-learn compares 32-bit inputs with its thresholds, so do the same here.
    values.push(Math.fround(value))
  }
  return { values }
}

function vote(root: number, values: number[]): number {
  let node = root
  while (forest.feature[node] !== -1) {
    node = values[forest.feature[node]] <= forest.threshold[node] ? node + 1 : forest.right[node]
  }
  return forest.right[node]
}

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Send patient values as JSON with a POST request.' },
      { status: 405, headers: { Allow: 'POST' } },
    )
  }

  let patient: unknown
  try {
    patient = await req.json()
  } catch {
    return Response.json({ error: 'The request body must be JSON.' }, { status: 400 })
  }
  if (typeof patient !== 'object' || patient === null || Array.isArray(patient)) {
    return Response.json({ error: 'Send one patient as a JSON object.' }, { status: 400 })
  }

  const input = readValues(patient as Patient)
  if ('error' in input) return Response.json(input, { status: 400 })

  const votes = forest.roots.map((root: number) => vote(root, input.values))
  const votesForDiabetes = votes.reduce((sum: number, v: number) => sum + v, 0)

  return Response.json({
    prediction: votesForDiabetes * 2 > votes.length ? 1 : 0,
    votesForDiabetes,
    trees: votes.length,
    votes: votes.join(''),
  })
}

export const config = { path: '/api/predict' }
