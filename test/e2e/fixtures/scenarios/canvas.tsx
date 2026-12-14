// GlobalCanvas features: render function children and the CSS helper classes.
// Param `fn`: use a render function as GlobalCanvas child
import React, { useRef } from 'react'
import { UseCanvas, ScrollScene, styles } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, bool, useMountLog } from '../harness'
import { TestScrollbar } from './basic'

function Extra() {
  useMountLog('extra')
  return null
}

export default function Canvas() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <>
      {bool('fn') ? (
        <TestCanvas>
          {(globalChildren: any) => (
            <>
              <Extra />
              <group name="wrapper">{globalChildren}</group>
            </>
          )}
        </TestCanvas>
      ) : (
        <TestCanvas />
      )}
      <TestScrollbar />
      <div style={{ position: 'relative', height: 2000 }}>
        <div
          ref={el}
          id="box"
          data-gl="#ff0000"
          style={{ position: 'absolute', top: 100, left: 100, width: 300, height: 200, outline: '1px dashed gray' }}
        >
          <UseCanvas>
            <ScrollScene track={el}>
              {(props: any) => <BoxMesh name="box" color="#ff0000" scale={props.scale} />}
            </ScrollScene>
          </UseCanvas>
        </div>
        <div style={{ position: 'absolute', top: 400, left: 100, color: 'rgb(0, 0, 255)' }}>
          <p id="hidden" className={styles.hidden}>
            hidden
          </p>
          <p id="hiddenWhenSmooth" className={styles.hiddenWhenSmooth}>
            hiddenWhenSmooth
          </p>
          <p id="transparentColor" className={styles.transparentColor}>
            transparentColor
          </p>
          <p id="transparentColorWhenSmooth" className={styles.transparentColorWhenSmooth}>
            transparentColorWhenSmooth
          </p>
        </div>
      </div>
    </>
  )
}
