import { useEffect, useMemo, useRef } from 'react'

function readAxes(settings) {
  const axes = []
  const pattern = /['"]?([a-zA-Z0-9]{4})['"]?\s+(-?[\d.]+)/g
  let match
  while ((match = pattern.exec(settings || '')) !== null) {
    axes.push({ name: match[1], value: Number(match[2]) })
  }
  return axes
}

function formatAxes(axes) {
  return axes.map(({ name, value }) => `'${name}' ${value}`).join(', ')
}

function falloffValue(distance, radius, falloff) {
  const closeness = Math.max(0, 1 - distance / radius)
  if (falloff === 'linear') return closeness
  if (falloff === 'gaussian') return Math.exp(-4 * (1 - closeness) ** 2)
  return Math.expm1(4 * closeness) / Math.expm1(4)
}

export default function VariableFontCursorProximity({
  as: Component = 'span',
  children,
  className = '',
  containerRef,
  radius = 60,
  falloff = 'exponential',
  fromFontVariationSettings = "'wght' 300",
  toFontVariationSettings = "'wght' 800",
  style,
  ...elementProps
}) {
  const itemRef = useRef(null)
  const fromAxes = useMemo(() => readAxes(fromFontVariationSettings), [fromFontVariationSettings])
  const toAxes = useMemo(() => readAxes(toFontVariationSettings), [toFontVariationSettings])

  useEffect(() => {
    const element = itemRef.current
    const container = containerRef?.current
    if (!element || !container) return undefined

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let point = null

    const apply = (progress) => {
      const axes = fromAxes.map((axis, index) => {
        const target = toAxes.find((item) => item.name === axis.name) || toAxes[index] || axis
        return { name: axis.name, value: Math.round(axis.value + (target.value - axis.value) * progress) }
      })
      element.style.fontVariationSettings = formatAxes(axes)
      const weight = axes.find((axis) => axis.name === 'wght')
      if (weight) element.style.fontWeight = String(weight.value)
    }

    const update = () => {
      frame = 0
      if (!point || motionPreference.matches) return
      const rect = element.getBoundingClientRect()
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height / 2
      const distance = Math.hypot(point.x - centerX, point.y - centerY)
      apply(distance < radius ? falloffValue(distance, radius, falloff) : 0)
    }

    const move = (event) => {
      if (event.pointerType === 'touch' || motionPreference.matches) return
      point = { x: event.clientX, y: event.clientY }
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    const leave = () => {
      point = null
      if (frame) window.cancelAnimationFrame(frame)
      frame = 0
      apply(0)
    }

    const focus = () => apply(1)
    container.addEventListener('pointermove', move, { passive: true })
    container.addEventListener('pointerleave', leave)
    element.addEventListener('focus', focus)
    element.addEventListener('blur', leave)
    apply(0)

    return () => {
      container.removeEventListener('pointermove', move)
      container.removeEventListener('pointerleave', leave)
      element.removeEventListener('focus', focus)
      element.removeEventListener('blur', leave)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [containerRef, falloff, fromAxes, fromFontVariationSettings, radius, toAxes, toFontVariationSettings])

  return <Component
    {...elementProps}
    ref={itemRef}
    className={className}
    style={{ ...style, fontVariationSettings: fromFontVariationSettings, fontWeight: readAxes(fromFontVariationSettings).find((axis) => axis.name === 'wght')?.value, transition: 'font-variation-settings 180ms ease, font-weight 180ms ease' }}
  >{children}</Component>
}
