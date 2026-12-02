/**
 * Tabs with no roving focus: every tab is its own tab stop and the arrows do
 * nothing. It renders identically to a correct tablist.
 */
export const stories = []

export function interaction() {
  return (
    <div className="at-naivetabs">
      <div className="at-naivetabs-list" role="tablist" aria-label="Sections">
        <button className="at-naivetabs-tab" role="tab" aria-selected="true">Overview</button>
        <button className="at-naivetabs-tab" role="tab" aria-selected="false">Activity</button>
        <button className="at-naivetabs-tab" role="tab" aria-selected="false" disabled>Archive</button>
      </div>
      <div role="tabpanel">Overview panel</div>
    </div>
  )
}
