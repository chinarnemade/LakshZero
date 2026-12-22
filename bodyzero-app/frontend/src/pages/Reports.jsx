
import { useEffect, useState } from 'react'
import {
  Download,
  Printer,
  FileSpreadsheet,
  FileJson,
  Image as ImageIcon,
  Database,
  Activity,
  Info
} from 'lucide-react'

import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

import {
  AnalysisPage,
  fatigueOnset,
  fmt,
  mmss,
  saveBlob,
  useAnalysedSession
} from '../components/analysis'

import { errorText, mediaToken, mediaUrl } from '../lib/api'


const CHARTS = [
  ['bzdi.png', 'BZDI per hold'],
  ['posture_trends.png', 'Posture measures over the session'],
  ['stillness.png', 'Movement during holds'],
  ['timeline.png', 'Session timeline'],
  ['skeleton_overlay.png', 'Body Zero vs the last hold'],
  ['minutes_sheet.png', 'Average posture, minute by minute'],
]

const DOWNLOADS = [
  { file: 'holds.csv', label: 'Hold-level measurements', icon: FileSpreadsheet },
  { file: 'camera_drift.csv', label: 'Camera drift data', icon: FileSpreadsheet },
  { file: 'frames.csv.gz', label: 'Compressed frame measurements', icon: Database },
  { file: 'summary.json', label: 'Pipeline session summary', icon: FileJson },
  { file: 'skeleton.json', label: 'Skeleton tracking data (JSON)', icon: FileJson },
  { file: 'skeleton.bin', label: 'Skeleton tracking data (binary)', icon: Database },
  { file: 'ai_insights.json', label: 'AI session insights', icon: FileJson },
]


function Img({ folder, token, file, title }) {
  const [ok, setOk] = useState(true)

  if (!ok) return null

  return (
    <figure className="break-inside-avoid">
      <figcaption className="text-sm font-medium text-bodyzero-muted mb-2">
        {title}
      </figcaption>

      <img
        src={mediaUrl(folder, token, file)}
        alt={title}
        onError={() => setOk(false)}
        className="w-full rounded-lg bg-white border border-bodyzero-border"
      />
    </figure>
  )
}


const EXPLANATIONS = {
  'Length': 'Total duration of the recorded shooting session.',
  'Aiming holds': 'Number of shooting holds identified by the pipeline.',
  'Pose tracked': 'Percentage of the session during which pose tracking was available.',
  'Body Zero': 'The baseline posture reference used for comparison.',
  'Mean BZDI': 'Average deviation from the athlete’s personal Body Zero baseline.',
  'Highest BZDI': 'Maximum recorded deviation from the personal Body Zero baseline.',
  'Posture drift': 'Comparison of detected posture drift against normal hold-to-hold variation.',
  'Possible fatigue onset': 'A provisional indicator based on recorded hold measurements, not a diagnosis.',
  'Mean hold': 'Average duration of the detected shooting holds.',
  'Holds per minute': 'Average number of detected holds per minute.',
  'Final 1.5 s steadier': 'Percentage of holds for which the final 1.5 seconds met the pipeline steadiness comparison.',
  'Stance re-sets': 'Number of detected stance adjustments.',
  'Camera shift (max)': 'Maximum detected camera or background movement in pixels.',
}


function Report({ data, folder }) {
  const s = data.summary || {}
  const holds = data.holds || []
  const motion = s.motion || {}

  const [token, setToken] = useState(null)
  const [error, setError] = useState('')
  const [failedFiles, setFailedFiles] = useState([])

  useEffect(() => {
    let active = true

    mediaToken(folder)
      .then(value => {
        if (active) setToken(value)
      })
      .catch(err => {
        if (active) setError(errorText(err))
      })

    return () => {
      active = false
    }
  }, [folder])

  const judged = s.drift_verdict !== 'too short to judge'
  const onset = judged ? fatigueOnset(holds) : null

  const metrics = [
    ['Length', `${fmt(s.duration_min, 1)} min`],
    ['Aiming holds', s.n_holds],
    ['Pose tracked', `${fmt(s.pose_tracked_pct, 0)}%`],
    ['Body Zero', `holds ${s.baseline_holds?.join('–') ?? '–'}`],
    ['Mean BZDI', fmt(s.bzdi_mean)],
    ['Highest BZDI', fmt(s.bzdi_max)],
    [
      'Posture drift',
      judged
        ? `${s.drift_verdict} (drift ÷ noise ${fmt(s.drift_vs_noise)})`
        : 'Too short to judge'
    ],
    [
      'Possible fatigue onset',
      !judged ? '–' : onset ? `from ${mmss(onset.t)} (hold ${onset.hold})` : 'None found'
    ],
    ['Mean hold', `${fmt(s.mean_hold_s, 1)} s`],
    ['Holds per minute', fmt(s.holds_per_min)],
    [
      'Final 1.5 s steadier',
      motion.final_steadier_than_hold_pct == null
        ? '–'
        : `${Math.round(motion.final_steadier_than_hold_pct)}% of holds`
    ],
    ['Stance re-sets', s.stance_resets?.length ?? 0],
    ['Camera shift (max)', `${fmt(s.camera_shift_max_px, 0)} px`],
  ]

  const minuteCount = Math.max(
    0,
    Math.ceil(Number(s.duration_min) || 0)
  )

  const minutes = Array.from(
    { length: minuteCount },
    (_, i) => i + 1
  )

  const downloadFile = async file => {
    if (!token) return

    try {
      const response = await fetch(mediaUrl(folder, token, file))

      if (!response.ok) {
        throw new Error(`${file}: ${response.status}`)
      }

      const blob = await response.blob()
      saveBlob(`${folder}_${file.split('/').pop()}`, blob)
    } catch (err) {
      setError(err.message)
    }
  }

  const downloadCSV = () => downloadFile('holds.csv')

  const toggleFailed = file => {
    setFailedFiles(previous => [...previous, file])
  }

  return (
    <div className="flex flex-col gap-5">

      {/* REPORT ACTIONS */}

      <div className="flex flex-wrap gap-3 print:hidden">
        <Button onClick={() => window.print()}>
          <Printer size={16} />
          Save as PDF / Print
        </Button>

        <Button
          variant="secondary"
          onClick={downloadCSV}
          disabled={!token}
        >
          <Download size={16} />
          Download holds CSV
        </Button>
      </div>

      <p className="text-xs text-bodyzero-muted print:hidden">
        Choose Save as PDF in the print dialog. Report files are
        protected by session-specific signed links.
      </p>

      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}


      {/* REPORT HEADER */}

      <header className="border-b border-bodyzero-border pb-4">
        <p className="text-xs uppercase tracking-[.18em] text-bodyzero-accent-bright mb-2">
          BodyZero Analytics · Technical Report
        </p>

        <h2 className="text-2xl sm:text-3xl font-bold">
          Shooting Session Report
        </h2>

        <p className="font-semibold mt-2">
          {s.athlete_name || 'Athlete'}
        </p>

        <p className="text-sm text-bodyzero-muted">
          {s.session_label || folder}
        </p>

        <p className="text-xs text-bodyzero-muted mt-2">
          Analysed {s.processed
            ? new Date(s.processed).toLocaleString()
            : '–'}
          {' · '}
          Printed {new Date().toLocaleDateString()}
        </p>
      </header>


      {/* 1. OVERVIEW */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <Activity size={19} className="text-cyan-400" />
          1. Session Overview
        </h3>

        <Card>
          <p className="text-sm leading-relaxed text-bodyzero-muted">
            This report contains the measurements and visual outputs
            generated by the BodyZero posture-analysis pipeline.
            It examines posture deviation from the athlete's personal
            Body Zero baseline, hold-level measurements, movement,
            tracking coverage and detected stance adjustments.
          </p>

          <p className="text-sm leading-relaxed text-bodyzero-muted mt-3">
            These measurements describe recorded posture patterns.
            They are not direct measurements of shooting score,
            accuracy or medical condition.
          </p>
        </Card>
      </section>


      {/* 2. METRICS */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          2. Technical Metrics
        </h3>

        <Card title="Recorded session measurements">
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5 text-sm">
            {metrics.map(([key, value]) => (
              <div
                key={key}
                className="flex justify-between gap-3 border-b border-bodyzero-border py-2"
              >
                <dt className="text-bodyzero-muted">{key}</dt>
                <dd className="text-right font-semibold">{value ?? '–'}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="Metric explanations">
          <div className="space-y-3">
            {metrics.map(([key]) => (
              <div key={key}>
                <p className="text-sm font-semibold">{key}</p>
                <p className="text-sm text-bodyzero-muted mt-1">
                  {EXPLANATIONS[key]}
                </p>
              </div>
            ))}
          </div>
        </Card>

        {Array.isArray(s.summary_text) && s.summary_text.length > 0 && (
          <Card title="Pipeline-generated summary">
            <ul className="list-disc pl-5 text-sm flex flex-col gap-2">
              {s.summary_text.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </Card>
        )}
      </section>


      {/* 3. BZDI */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          3. Body Zero Deviation Index (BZDI)
        </h3>

        <Card>
          <p className="text-sm text-bodyzero-muted leading-relaxed">
            BZDI represents deviation from the athlete's personal
            Body Zero baseline. A value of zero represents the
            reference baseline. Increasing values indicate greater
            deviation from that reference.
          </p>

          <p className="text-sm text-bodyzero-muted leading-relaxed mt-3">
            A lower BZDI means closer alignment with the baseline.
            It does not independently prove improved shooting
            accuracy or stability.
          </p>
        </Card>
      </section>


      {/* 4. ACTUAL PIPELINE CHARTS */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          4. Pipeline-Generated Charts
        </h3>

        {token ? (
          <Card title="Original analysis charts">
            <div className="grid md:grid-cols-2 print:grid-cols-1 gap-5">
              {CHARTS.map(([file, title]) => (
                <Img
                  key={file}
                  folder={folder}
                  token={token}
                  file={file}
                  title={title}
                />
              ))}
            </div>
          </Card>
        ) : (
          <Card>Loading charts…</Card>
        )}
      </section>


      {/* 5. ALL MINUTE IMAGES */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          5. Minute-by-Minute Posture Outputs
        </h3>

        <Card>
          <p className="text-sm text-bodyzero-muted mb-4">
            Original posture visualisations generated for each
            minute of the session.
          </p>

          {token && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {minutes.map(minute => {
                const file = `minutes/minute_${String(minute).padStart(2, '0')}.png`

                if (failedFiles.includes(file)) return null

                return (
                  <figure
                    key={minute}
                    className="break-inside-avoid min-w-0"
                  >
                    <p className="text-xs text-bodyzero-muted mb-2">
                      Minute {String(minute).padStart(2, '0')}
                    </p>

                    <img
                      src={mediaUrl(folder, token, file)}
                      alt={`Pipeline posture output for minute ${minute}`}
                      className="w-full rounded-lg bg-white border border-bodyzero-border"
                      onError={() => toggleFailed(file)}
                    />
                  </figure>
                )
              })}
            </div>
          )}
        </Card>
      </section>


      {/* 6. DOWNLOAD ALL PIPELINE DATA */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          6. Original Pipeline Data Files
        </h3>

        <Card>
          <p className="text-sm text-bodyzero-muted mb-4">
            Download the original data files generated during
            this session's analysis.
          </p>

          <div className="space-y-2">
            {DOWNLOADS.map(({ file, label, icon: Icon }) => (
              <div
                key={file}
                className="flex flex-wrap justify-between items-center gap-3 border-b border-bodyzero-border py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon size={19} className="text-cyan-400 shrink-0" />

                  <div className="min-w-0">
                    <p className="text-sm font-medium">{label}</p>
                    <p className="text-xs text-bodyzero-muted">{file}</p>
                  </div>
                </div>

                <button
                  onClick={() => downloadFile(file)}
                  disabled={!token}
                  className="text-sm inline-flex items-center gap-2 text-cyan-400 hover:text-cyan-300 disabled:opacity-40 print:hidden"
                >
                  <Download size={15} />
                  Download
                </button>
              </div>
            ))}
          </div>
        </Card>
      </section>


      {/* 7. DRIFT */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          7. Posture Drift Interpretation
        </h3>

        <Card>
          <p className="text-sm text-bodyzero-muted leading-relaxed">
            The drift-to-noise comparison evaluates detected
            posture drift against normal hold variation.
          </p>

          <p className="text-2xl font-bold mt-4">
            {fmt(s.drift_vs_noise)}
          </p>

          <p className="text-sm mt-1">
            {judged ? s.drift_verdict : 'Too short to judge'}
          </p>

          <div className="text-sm text-bodyzero-muted space-y-2 mt-4">
            <p>
              Below 2.0: not distinguishable from normal hold
              variation under the pipeline's rule.
            </p>

            <p>
              2.0 or above: suggests possible meaningful drift,
              not conclusive proof of a physical or performance change.
            </p>
          </div>
        </Card>
      </section>


      {/* 8. LIMITATIONS */}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          8. Measurement Limitations
        </h3>

        <Card>
          <ul className="list-disc pl-5 text-sm text-bodyzero-muted space-y-2">
            <li>BZDI measures deviation from a personal baseline, not shooting accuracy.</li>
            <li>Camera movement and pose tracking coverage can affect measurements.</li>
            <li>Drift interpretation is based on the pipeline threshold and is not proof of cause.</li>
            <li>Possible fatigue onset is provisional and should be checked against the athlete's own tiredness ratings.</li>
            <li>Results should be considered alongside other training and performance information.</li>
          </ul>
        </Card>
      </section>


      {/* FOOTER */}

      <footer className="border-t border-bodyzero-border pt-4">
        <p className="text-xs text-bodyzero-muted leading-relaxed">
          Confidential pilot data, Lakshya Shooting Club.
          Not to be shared or published without the club's written permission.
        </p>

        <p className="text-xs text-bodyzero-muted mt-2">
          BodyZero Analytics · Technical Session Report
        </p>
      </footer>

    </div>
  )
}


export default function Reports() {
  const state = useAnalysedSession()

  return (
    <AnalysisPage title="Reports" state={state}>
      {(data) => (
        <Report
          data={data}
          folder={state.folder}
        />
      )}
    </AnalysisPage>
  )
}
