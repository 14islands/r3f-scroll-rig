// Fixture app: renders the scenario named in ?scenario=
import '@14islands/r3f-scroll-rig/css'
import React from 'react'
import { createRoot } from 'react-dom/client'

import { param } from './harness'
import { scenarios } from './scenarios'

const name = param('scenario', 'basic')
const Scenario = scenarios[name]
if (!Scenario) throw new Error(`Unknown scenario "${name}". Available: ${Object.keys(scenarios).join(', ')}`)

createRoot(document.getElementById('root')!).render(<Scenario />)
