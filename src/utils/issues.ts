// Same lists the phone app offers (constants/Enums.ts, constants/IssueCategory.ts). The stored values
// (`value`) stay exactly as the phone app sends them, so dispatch sees the same data; only the words a
// driver reads (`label`) are plain, and the choices a driver most often needs come first.

export type Choice = { value: string; label: string };

type IssueType = Choice & { categories: Choice[] };

/** `value` is the phone app's type name; it is stored as `underscore(value)`, e.g. `payload_cargo`. */
export const ISSUE_TYPES: IssueType[] = [
  {
    value: 'Vehicle',
    label: 'Vehicle',
    categories: [
      { value: 'Mechanical Problems', label: 'Breakdown or mechanical problem' },
      { value: 'Tire Issues', label: 'Tyre problem' },
      { value: 'Cosmetic Damages', label: 'Body damage (dents, scratches)' },
      { value: 'Electronics and Instruments', label: 'Lights, dashboard or electrics' },
      { value: 'Maintenance Alerts', label: 'Service due or warning light' },
      { value: 'Fuel Efficiency Issues', label: 'Using too much fuel' },
    ],
  },
  {
    value: 'Route',
    label: 'Road or route',
    categories: [
      { value: 'Blocked Routes', label: 'Road blocked' },
      { value: 'Safety Concerns', label: 'Unsafe road or area' },
      { value: 'Unfavorable Weather Conditions', label: 'Bad weather' },
      { value: 'Inefficient Routes', label: 'Route is too long or wrong' },
      { value: 'Environmental Considerations', label: 'Environmental concern' },
    ],
  },
  {
    value: 'Payload Cargo',
    label: 'Goods',
    categories: [
      { value: 'Damaged Goods', label: 'Goods damaged' },
      { value: 'Misplaced Goods', label: 'Goods missing or misplaced' },
      { value: 'Incorrect Cargo Loading', label: 'Loaded wrongly' },
      { value: 'Temperature-Sensitive Goods', label: 'Too warm or too cold' },
      { value: 'Documentation Issues', label: 'Paperwork problem' },
    ],
  },
  {
    value: 'Customer',
    label: 'Customer',
    categories: [
      { value: 'Communication Breakdown', label: "Can't reach the customer" },
      { value: 'Order Errors', label: 'Wrong order' },
      { value: 'Billing Discrepancies', label: 'Payment or billing problem' },
      { value: 'Service Quality', label: 'Service problem' },
      { value: 'Feedback and Suggestions', label: 'Feedback' },
    ],
  },
  {
    value: 'Driver',
    label: 'Me or my work',
    categories: [
      { value: 'Health and Safety Violations', label: 'Health or safety' },
      { value: 'Time Management', label: 'Running late' },
      { value: 'Documentation', label: 'Licence or documents' },
      { value: 'Communication', label: 'Communication' },
      { value: 'Training Needs', label: 'I need training' },
      { value: 'Behavior Concerns', label: 'Behaviour concern' },
    ],
  },
  {
    value: 'Security',
    label: 'Security',
    categories: [
      { value: 'Physical Security', label: 'Theft or threat' },
      { value: 'Unauthorized Access', label: 'Unauthorised access' },
      { value: 'Data Concerns', label: 'Data concern' },
      { value: 'Data Integrity Issues', label: 'Wrong data' },
    ],
  },
  {
    value: 'Operational',
    label: 'Operations',
    categories: [
      { value: 'Resource Allocation', label: 'Not enough vehicles or staff' },
      { value: 'Communication', label: 'Communication' },
      { value: 'Compliance', label: 'Rules and compliance' },
      { value: 'Cost Overruns', label: 'Costs too high' },
      { value: 'Vendor Management Issues', label: 'Supplier problem' },
    ],
  },
  {
    value: 'Software Technical',
    label: 'App or technical',
    categories: [
      { value: 'Bugs', label: "Something isn't working" },
      { value: 'Performance', label: 'App is slow' },
      { value: 'UI/UX Concerns', label: 'Hard to use' },
      { value: 'Integration Failures', label: 'Systems not connecting' },
      { value: 'Security Vulnerabilities', label: 'Security weakness' },
      { value: 'Feature Requests', label: 'Feature idea' },
    ],
  },
  {
    value: 'Environmental Sustainability',
    label: 'Fuel and environment',
    categories: [
      { value: 'Fuel Consumption', label: 'Fuel use' },
      { value: 'Carbon Footprint', label: 'Emissions' },
      { value: 'Waste Management', label: 'Waste' },
      { value: 'Green Initiatives Opportunities', label: 'Idea to cut waste or emissions' },
    ],
  },
];

/**
 * Priorities a driver can choose. The phone app also offers "Scheduled Maintenance" and
 * "Operational Suggestion", which are not priorities; they stay readable on old reports
 * (see LEGACY_PRIORITIES) and stay selectable when editing a report that already has one.
 */
export const ISSUE_PRIORITIES: Choice[] = [
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'Critical', label: 'Critical' },
];

export const LEGACY_PRIORITIES: Choice[] = [
  { value: 'Scheduled Maintenance', label: 'Planned maintenance' },
  { value: 'Operational Suggestion', label: 'Suggestion' },
];
