const form = document.querySelector('#patient')
const forest = document.querySelector('#forest')
const verdict = document.querySelector('#verdict')
const tally = document.querySelector('#tally')
const errorText = document.querySelector('#error')
const submit = document.querySelector('#submit')

// Column order of the dataset, used by the example buttons.
const COLUMNS = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age']
const TREES = 500

function drawForest(votes) {
  // Diabetes votes come first, so the size of each side is easy to compare.
  const sorted = [...votes].sort().reverse()
  forest.replaceChildren(
    ...sorted.map((vote, i) => {
      const dot = document.createElement('i')
      dot.className = `dot ${vote === '1' ? 'yes' : vote === '0' ? 'no' : ''}`
      dot.style.setProperty('--i', i)
      return dot
    }),
  )
}

function showError(message) {
  errorText.textContent = message
  errorText.hidden = !message
}

// A result only describes the values it was made from, so clear it when they change.
function clearResult() {
  verdict.textContent = 'No votes yet'
  tally.textContent = 'Fill in the measurements and select Predict.'
  forest.className = ''
  drawForest('-'.repeat(TREES))
}

let request = 0

function valuesChanged() {
  request++
  submit.disabled = false
  showError('')
  clearResult()
}

form.addEventListener('input', (event) => {
  event.target.removeAttribute('aria-invalid')
  valuesChanged()
})

for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    button.dataset.example.split(',').forEach((value, i) => {
      const input = form.elements[COLUMNS[i]]
      input.value = value
      input.removeAttribute('aria-invalid')
    })
    valuesChanged()
  })
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const inputs = COLUMNS.map((name) => form.elements[name])
  for (const input of inputs) input.toggleAttribute('aria-invalid', false)
  const invalid = [...form.querySelectorAll('input')].filter((input) => !input.checkValidity())
  if (invalid.length) {
    for (const input of invalid) input.setAttribute('aria-invalid', 'true')
    invalid[0].focus()
    showError('Enter a number that is 0 or more in each marked field. Pregnancies and age must be whole numbers.')
    return
  }

  const current = ++request
  showError('')
  submit.disabled = true
  forest.className = 'counting'
  try {
    const response = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(inputs.map((input) => [input.name, input.valueAsNumber]))),
    })
    const result = await response.json()
    if (current !== request) return
    if (!response.ok) throw new Error(result.error)

    verdict.textContent = result.prediction === 1 ? 'Diabetes predicted' : 'No diabetes predicted'
    tally.textContent = `${result.votesForDiabetes} of ${result.trees} trees voted diabetes.`
    drawForest(result.votes)
    forest.className = 'counted'
  } catch {
    if (current !== request) return
    clearResult()
    showError("The prediction didn't load. Check your connection and select Predict again.")
  } finally {
    if (current === request) submit.disabled = false
  }
})

clearResult()

const model = await fetch('/model.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
if (model) {
  const line = document.querySelector('#model')
  line.textContent =
    `The model learned from ${model.training} of the ${model.records} records in the Pima Indians Diabetes Dataset. ` +
    `On the other ${model.testing}, it was right ${(model.accuracy * 100).toFixed(1)}% of the time.`
  line.hidden = false
}
