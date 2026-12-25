// Development only, loaded on demand: one OpenTelemetry trace and a few
// metrics per photo import, exported over OTLP/HTTP through the dev server's
// /__dev/otlp proxy to the OpenTelemetry Collector (README, Photo import
// captures). A collector that isn't running only fails the export.
import { context, trace, type Attributes } from '@opentelemetry/api'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { BatchSpanProcessor, WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION, ATTR_USER_AGENT_ORIGINAL } from '@opentelemetry/semantic-conventions'
import type { CaptureSession } from './capture-manifest'

const OTLP = '/__dev/otlp'

let providers: { tracer: WebTracerProvider; meter: MeterProvider } | undefined

function setUp(s: Pick<CaptureSession, 'device' | 'appVersion'>) {
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: 'piano-staff-web',
    // production telemetry (Faro) says "production"
    'deployment.environment.name': 'development',
    [ATTR_SERVICE_VERSION]: s.appVersion,
    [ATTR_USER_AGENT_ORIGINAL]: s.device.userAgent,
    ...(s.device.cores ? { 'device.cores': s.device.cores } : {}),
    ...(s.device.memory ? { 'device.memory_gb': s.device.memory } : {}),
    'screen.width': s.device.screen.width,
    'screen.height': s.device.screen.height,
    'screen.pixel_ratio': s.device.screen.pixelRatio,
  })
  const url = (signal: string) => new URL(`${OTLP}/v1/${signal}`, location.origin).href
  return {
    tracer: new WebTracerProvider({
      resource,
      spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: url('traces') }))],
    }),
    meter: new MeterProvider({
      resource,
      readers: [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter({ url: url('metrics') }),
          exportIntervalMillis: 60_000,
        }),
      ],
    }),
  }
}

/** Records one import as a trace (root span `photo-import`) and metrics;
 * returns the trace id. */
export function recordImport(s: Omit<CaptureSession, 'traceId'>): string {
  providers ??= setUp(s)
  const tracer = providers.tracer.getTracer('piano-staff/import-capture')
  const reading = s.reading
  const tr = reading?.trace
  const steps = tr?.steps ?? s.steps
  const warnings = s.photos.map((p) => p.check?.warning).filter((w): w is NonNullable<typeof w> => !!w)
  const attributes: Attributes = {
    'omr.capture': s.id,
    'omr.outcome': s.outcome,
    'omr.photos': s.photos.length,
    ...(s.pdfs.length
      ? {
          'omr.pdfs': s.pdfs.length,
          'omr.pdf.pages': s.pdfs.reduce((n, p) => n + p.pages.length, 0),
          'omr.pdf.pages_left_out': s.pdfs.reduce((n, p) => n + p.pages.filter((pg) => pg.leftOut).length, 0),
        }
      : {}),
    'omr.app.version': s.appVersion,
    ...(s.error ? { 'omr.error': s.error } : {}),
    ...(warnings.length ? { 'omr.warnings': warnings } : {}),
    ...(tr
      ? {
          'omr.reader': tr.reader,
          'omr.tilt': tr.pages.map((p) => p.tilt),
          'omr.straightened': tr.pages.map((p) => p.straightened),
          'omr.staves': tr.pages.map((p) => p.staves),
          'omr.tokens': tr.lines.reduce((n, l) => n + l.tokens.length, 0),
        }
      : {}),
    ...(reading
      ? {
          'omr.lines': reading.lines.length,
          'omr.repeated': reading.repeated,
          'omr.line.confidence': reading.lines.map((l) => l.confidence ?? -1),
        }
      : {}),
    ...(s.preview ? { 'omr.bars_off': s.preview.bars.length, 'omr.unsure_lines': s.preview.unsure.length } : {}),
  }
  const root = tracer.startSpan('photo-import', { startTime: s.startedAt, attributes })
  const parent = trace.setSpan(context.active(), root)
  const child = (name: string, start: number, end: number, attrs: Attributes = {}) =>
    tracer.startSpan(name, { startTime: start, attributes: attrs }, parent).end(end)
  s.photos.forEach((p, i) => {
    if (p.checked)
      child('check', p.checked[0], p.checked[1], {
        'omr.photo': i + 1,
        'omr.lines': p.check?.lines.length ?? 0,
        ...(p.check?.warning ? { 'omr.warning': p.check.warning } : {}),
      })
  })
  s.pdfs.forEach((pdf, i) =>
    child('pdf-open', pdf.opened[0], pdf.opened[1], {
      'omr.pdf': i + 1,
      'omr.pdf.pages': pdf.pages.length,
      'omr.pdf.width': pdf.width,
      'omr.pdf.height': pdf.height,
    }),
  )
  for (const { step, photo, start, end } of steps) child(step, start, end, photo ? { 'omr.photo': photo } : {})
  const readEnd = steps.length ? Math.max(...steps.map((st) => st.end)) : undefined
  if (reading && readEnd !== undefined) child('preview', readEnd, s.endedAt)
  root.end(s.endedAt)

  const meter = providers.meter.getMeter('piano-staff/import-capture')
  const stepDuration = meter.createHistogram('omr.step.duration', { unit: 'ms' })
  for (const { step, start, end } of steps) stepDuration.record(end - start, { step })
  if (steps.length && readEnd !== undefined)
    meter.createHistogram('omr.read.duration', { unit: 'ms' }).record(readEnd - Math.min(...steps.map((st) => st.start)))
  const confidence = meter.createHistogram('omr.line.confidence')
  for (const l of reading?.lines ?? []) if (l.confidence !== undefined) confidence.record(l.confidence)
  meter.createCounter('omr.imports').add(1, { outcome: s.outcome })
  meter.createCounter('omr.lines').add(reading?.lines.length ?? 0)

  // sent now rather than on the next interval; a failed export changes nothing
  void providers.tracer.forceFlush().catch(() => {})
  void providers.meter.forceFlush().catch(() => {})
  return root.spanContext().traceId
}
