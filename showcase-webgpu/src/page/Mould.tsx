import { Photo, SolidText } from './parts'

export function Mould() {
  return (
    <section className="mould">
      <div className="mould-text">
        <SolidText as="h2" className="title">
          An &lt;img&gt; is a mould
        </SolidText>
        <SolidText shape="lines" className="body">
          CSS gives the image its size. The rig follows it, and the sand fills it from the bottom, one grain for every
          place. Scroll back up and gravity turns around.
        </SolidText>
      </div>
      <Photo id="blacksand-mountains" station={1} large className="mould-photo" />
    </section>
  )
}
