import {
  LayoutDashboard,
  Users,
  UserPlus,
  UserCheck,
  BadgeIndianRupee,
  Wallet,
  CreditCard,
  Receipt,
  Megaphone,
  BarChart3,
  Target,
  Globe,
  Smartphone,
  BriefcaseBusiness,
  UserCog,
  BrainCircuit,
  Bot,
  FileBarChart,
  Bell,
  LifeBuoy,
  Settings,
  ShieldCheck,
  Activity,
  Database,
  KeyRound,
  ClipboardList,
  FolderKanban,
  ClipboardCheck,
  MonitorSmartphone,
  TrendingUp,
  DollarSign,
  Building2,
  Workflow,
} from "lucide-react";

export const sidebarConfig = {

admin: [

{
section:"OVERVIEW",

items:[

{
label:"Dashboard",
icon:LayoutDashboard,
path:"/admin/dashboard"
},

{
label:"Business Overview",
icon:TrendingUp,
path:"/admin/business-overview"
},

{
label:"Live Activity",
icon:Activity,
path:"/admin/live-activity"
}

]

},

//////////////////////////////////////////////////

{

section:"CRM & LEADS",

items:[

{
label:"Lead Dashboard",
icon:ClipboardList,
path:"/admin/leads"
},

{
label:"New Leads",
icon:UserPlus,
path:"/admin/leads/new"
},

{
label:"Hot Leads",
icon:Target,
path:"/admin/leads/hot"
},

{
label:"Warm Leads",
icon:TrendingUp,
path:"/admin/leads/warm"
},

{
label:"Cold Leads",
icon:Users,
path:"/admin/leads/cold"
},

{
label:"Lost Leads",
icon:FolderKanban,
path:"/admin/leads/lost"
},

{
label:"Follow Ups",
icon:ClipboardCheck,
path:"/admin/followups"
}

]

},

//////////////////////////////////////////////////

{

section:"CUSTOMERS",

items:[

{
label:"All Customers",
icon:Users,
path:"/admin/customers"
},

{
label:"Customer Accounts",
icon:Building2,
path:"/admin/customer-accounts"
},

{
label:"Business Profiles",
icon:BriefcaseBusiness,
path:"/admin/business-profiles"
},

{
label:"Subscriptions",
icon:CreditCard,
path:"/admin/subscriptions"
}

]

},

//////////////////////////////////////////////////

{

section:"BUDGET & BILLING",

items:[

{
label:"Budget Allocation",
icon:BadgeIndianRupee,
path:"/admin/budget-allocation"
},
{
  label: "Campaign Management",
  icon: Megaphone,
  path: "/admin/campaign-management"
},

{
label:"Payments",
icon:Wallet,
path:"/admin/payments"
},

{
label:"Invoices",
icon:Receipt,
path:"/admin/invoices"
},

{
label:"Transactions",
icon:DollarSign,
path:"/admin/transactions"
}

]

},

//////////////////////////////////////////////////

{

section:"MARKETING",

items:[

{
label:"Campaign Manager",
icon:Megaphone,
path:"/admin/campaigns"
},

{
label:"Meta Ads",
icon:MonitorSmartphone,
path:"/admin/meta-ads"
},

{
label:"Google Ads",
icon:BarChart3,
path:"/admin/google-ads"
},

{
label:"Campaign Analytics",
icon:FileBarChart,
path:"/admin/campaign-analytics"
}

]

},

//////////////////////////////////////////////////

{

section:"WEBSITES & APPS",

items:[

{
label:"Websites",
icon:Globe,
path:"/admin/websites"
},

{
label:"Mobile Apps",
icon:Smartphone,
path:"/admin/mobile-apps"
}

]

},

//////////////////////////////////////////////////

{

section:"EMPLOYEES",

items:[

{
label:"Employee Dashboard",
icon:UserCog,
path:"/admin/employees"
},

{
label:"Task Management",
icon:Workflow,
path:"/admin/tasks"
},

{
label:"Performance",
icon:TrendingUp,
path:"/admin/performance"
}

]

},

//////////////////////////////////////////////////

{

section:"AI & AUTOMATION",

items:[

{
label:"AI Dashboard",
icon:BrainCircuit,
path:"/admin/ai"
},

{
label:"Automation",
icon:Bot,
path:"/admin/automation"
}

]

},

//////////////////////////////////////////////////

{

section:"REPORTS",

items:[

{
label:"Business Reports",
icon:FileBarChart,
path:"/admin/reports"
}

]

},

//////////////////////////////////////////////////

{

section:"SUPPORT",

items:[

{
label:"Notifications",
icon:Bell,
path:"/admin/notifications"
},

{
label:"Support Center",
icon:LifeBuoy,
path:"/admin/support"
}

]

},

//////////////////////////////////////////////////

{

section:"SYSTEM",

items:[

{
label:"Roles & Permissions",
icon:ShieldCheck,
path:"/admin/roles"
},

{
label:"API Management",
icon:KeyRound,
path:"/admin/apis"
},

{
label:"Database Logs",
icon:Database,
path:"/admin/database"
},

{
label:"Settings",
icon:Settings,
path:"/admin/settings"
}

]

}

]

};