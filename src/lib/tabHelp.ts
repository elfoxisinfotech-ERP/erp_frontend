import { TAB_PERMISSION_REGISTRY, type TabKey } from "@/lib/tabPermissions"

export type TabHelp = {
  what: string
  where: string
  view: string
  edit: string
}

export const TAB_HELP: Record<TabKey, TabHelp> = {
  dashboard: {
    what: "Plant home. Daily output, attendance, and the notices for this login.",
    where: "Sidebar, CORE, Dashboard. Path /dashboard.",
    view: "Opens the dashboard and its figures.",
    edit: "Lets this login use dashboard actions that write, such as dismissing a notice meant for them.",
  },
  reports: {
    what: "Analytics and reports for production, stock, and money this role is allowed to see.",
    where: "Sidebar, CORE, Analytics & Reports. Path /reports.",
    view: "Opens the reports.",
    edit: "Lets this login run report actions that write.",
  },
  payments: {
    what: "GST and Non-GST payment books. The two books stay apart.",
    where: "Sidebar, CORE, Payments. Path /payments.",
    view: "Opens the payment books and their rows.",
    edit: "Lets this login add or change payment rows.",
  },
  production: {
    what: "Production Floor. Department cards, jobs, scrap, and the day's lines.",
    where: "Sidebar, OPERATIONS, Production Floor. Path /production.",
    view: "Opens the floor and the job queue.",
    edit: "Lets this login create jobs, log floor lines, and change job state.",
  },
  staff: {
    what: "Operator Station. The floor login's assigned department station, where that person logs work on the running job.",
    where: "Sidebar, OPERATIONS, Operator Station. Path /staff. Admins do not get this tab unless it is granted.",
    view: "Opens the station for the departments assigned to this login.",
    edit: "Lets this login log output, scrap, and stage actions on that station.",
  },
  departments: {
    what: "Department list, machines, wages this role can see, and the live department desk.",
    where: "Sidebar, OPERATIONS, Departments. Path /departments.",
    view: "Opens departments and the live desk.",
    edit: "Lets this login change departments, machines, and floor setup.",
  },
  products: {
    what: "Products catalog, recipes, and bought goods.",
    where: "Sidebar, INVENTORY, Products Catalog. Path /products.",
    view: "Opens the catalog and product records.",
    edit: "Lets this login add or change products and recipes.",
  },
  materials: {
    what: "Raw Materials, Parts, and Scrap stock, including the item ledger.",
    where: "Sidebar, INVENTORY, Raw Materials. Paths /materials, /materials?class=PART, and /materials?class=SCRAP.",
    view: "Opens stock lists, item records, and ledgers.",
    edit: "Lets this login add or change materials, parts, and stock adjustments.",
  },
  purchases: {
    what: "Purchase orders and incoming material.",
    where: "Sidebar, COMMERCE, Purchase Orders. Path /purchases.",
    view: "Opens purchase orders.",
    edit: "Lets this login create, receive, or change purchase orders.",
  },
  sales: {
    what: "Sales orders, invoices, invoice PDFs, and Send on WhatsApp.",
    where: "Sidebar, COMMERCE, Sales and Dispatch, Sales. Path /sales.",
    view: "Opens sales orders and invoices.",
    edit: "Lets this login create or change sales orders and invoices.",
  },
  dispatch: {
    what: "Dispatch challans linked to a sales order, including the challan photo and Send Challan on WhatsApp.",
    where: "Sidebar, COMMERCE, Sales and Dispatch, Dispatch. Path /dispatch.",
    view: "Opens dispatch orders and stored challan files.",
    edit: "Lets this login upload a challan and send it on WhatsApp.",
  },
  customers: {
    what: "Customer clients used on sales.",
    where: "Sidebar, COMMERCE, Customer Clients. Path /customers.",
    view: "Opens the customer list.",
    edit: "Lets this login add or change customers.",
  },
  suppliers: {
    what: "Supplier vendors used on purchases.",
    where: "Sidebar, COMMERCE, Supplier Vendors. Path /suppliers.",
    view: "Opens the supplier list.",
    edit: "Lets this login add or change suppliers.",
  },
  accountant: {
    what: "Approval Queue for jobs and payments.",
    where: "Sidebar, ADMINISTRATION, Approval Queue. Paths /accountant/jobs and /accountant/payments.",
    view: "Opens the approval queues.",
    edit: "Lets this login approve or reject jobs and payments.",
  },
  activity: {
    what: "Activity log of plant actions.",
    where: "Sidebar, ADMINISTRATION, Activity log. Path /activity.",
    view: "Opens the activity log.",
    edit: "Lets this login use activity actions that write.",
  },
  users: {
    what: "Personnel and Access. Invites, member records, and this Tab Access grid.",
    where: "Sidebar, ADMINISTRATION, Personnel & Access. Path /users.",
    view: "Opens the personnel list.",
    edit: "Lets this login invite members and change access, within the existing role rules.",
  },
  settings: {
    what: "Company Profile and the colour paletter.",
    where: "Sidebar, ADMINISTRATION, Company Profile. Paths /settings/company and /settings/colour-paletter.",
    view: "Opens company settings.",
    edit: "Lets this login change company details and colours.",
  },
}

export function tabHelpShot(tab: TabKey, state: "page" | "hidden" | "view-only") {
  const file = tab === "dispatch" ? "sales" : tab
  return `/tab-help/${file}-${state}.png`
}

export function tabHelpTitle(tab: TabKey) {
  return TAB_PERMISSION_REGISTRY[tab]
}
