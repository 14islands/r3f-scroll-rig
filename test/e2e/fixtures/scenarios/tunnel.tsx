// Prop tunneling from DOM components into the GlobalCanvas:
// - <UseCanvas> with an element child (props applied with cloneElement)
// - <UseCanvas> with a function child (receives scroll rig state + props)
// - useCanvas() hook and its returned `set` function
// - ScrollScene tunneling unknown props to its child
// Controls: color, fnColor, width (px of the tunnel box), sceneProp
import React, { useEffect, useRef } from 'react'
import { UseCanvas, ScrollScene, useCanvas } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, useControl, useMountLog } from '../harness'
import { TestScrollbar } from './basic'

const box = (top: number, left: number, width = 300, height = 160): React.CSSProperties => ({
  position: 'absolute',
  top,
  left,
  width,
  height,
  outline: '1px dashed gray',
})

// element child: receives tunneled props via cloneElement
function TunnelMesh({ track, color, sceneProp }: any) {
  useMountLog('tunnel-mesh')
  useEffect(() => {
    rig.values.tunnelColor = color
  }, [color])
  return (
    <ScrollScene track={track} extra={sceneProp}>
      {(props: any) => {
        rig.values.scrollSceneExtra = props.extra
        return <BoxMesh name="tunnel" color={color} scale={props.scale} />
      }}
    </ScrollScene>
  )
}

function FnMesh({ track, color, received }: any) {
  useMountLog('fn-mesh')
  rig.values.fnReceived = received
  return (
    <ScrollScene track={track}>{(props: any) => <BoxMesh name="fn" color={color} scale={props.scale} />}</ScrollScene>
  )
}

function HookMesh({ track, color }: any) {
  useMountLog('hook-mesh')
  return (
    <ScrollScene track={track}>{(props: any) => <BoxMesh name="hook" color={color} scale={props.scale} />}</ScrollScene>
  )
}

export default function Tunnel() {
  const tunnelEl = useRef<HTMLDivElement>(null!)
  const fnEl = useRef<HTMLDivElement>(null!)
  const hookEl = useRef<HTMLDivElement>(null!)
  const color = useControl('color', '#ff0000')
  const fnColor = useControl('fnColor', '#00ff00')
  const width = useControl('width', 300)
  const sceneProp = useControl('sceneProp', 'first')
  const hookColor = useControl('hookColor', '#0000ff')

  const setHook = useCanvas(<HookMesh track={hookEl} />, { track: hookEl, color: '#0000ff' })
  useEffect(() => {
    rig.values.setHookColor = (c: string) => {
      rig.set({ hookColor: c })
      setHook({ color: c })
    }
  }, [setHook])

  return (
    <>
      <TestCanvas />
      <TestScrollbar />
      <div style={{ position: 'relative', height: 2000 }}>
        <div ref={tunnelEl} id="tunnel" data-gl={color} style={box(80, 80, width)}>
          <UseCanvas track={tunnelEl} color={color} sceneProp={sceneProp}>
            <TunnelMesh />
          </UseCanvas>
        </div>
        <div ref={fnEl} id="fn" data-gl={fnColor} style={box(80, 500)}>
          <UseCanvas track={fnEl} color={fnColor}>
            {(props: any) => (
              <FnMesh
                track={props.track}
                color={props.color}
                received={Object.fromEntries(
                  Object.entries(props).map(([k, v]) => [k, typeof v === 'function' ? 'function' : typeof v])
                )}
              />
            )}
          </UseCanvas>
        </div>
        <div ref={hookEl} id="hook" data-gl={hookColor} style={box(340, 80)} />
      </div>
    </>
  )
}
