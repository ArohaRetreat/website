// Render Strato at build time. The browser receives native controls with
// Studio's existing event handlers. No reservations enter this renderer.
import { renderToStaticMarkup } from "react-dom/server";
import { IntlProvider } from "react-intl";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import {
  ArrowRightIcon, ArrowUpIcon, CalendarIcon, ChatIcon, ClockIcon, DesktopIcon,
  DotMenuIcon, EditIcon, GridIcon, GroupIcon, HomeIcon, ListIcon, LockIcon,
  MagnifyingGlassIcon, MailIcon, MenuIcon, MoneyIcon, PlusIcon, RefreshIcon,
  SettingIcon, SplitPanelLeftIcon, SparklineIcon, ChevronDownSmallIcon,
} from "@dynatrace/strato-icons";

const render = (element) => renderToStaticMarkup(<IntlProvider locale="en">{element}</IntlProvider>);
const icons = {
  agent: ChatIcon, appearance: SettingIcon, calendar: CalendarIcon, dashboard: GridIcon,
  guests: GroupIcon, inventory: HomeIcon, mail: MailIcon, menu: MenuIcon, more: DotMenuIcon,
  overview: ListIcon, panel: SplitPanelLeftIcon, payments: MoneyIcon, plus: PlusIcon,
  search: MagnifyingGlassIcon, today: ClockIcon, website: DesktopIcon, access: LockIcon,
  arrow: ArrowRightIcon, send: ArrowUpIcon, reset: EditIcon, report: SparklineIcon,
  refresh: RefreshIcon, down: ChevronDownSmallIcon,
};

export default {
  icons: Object.fromEntries(Object.entries(icons).map(([key, Icon]) => [key, render(<Icon />)])),
  title: render(<Heading level={4} as="h1">__CONTENT__</Heading>),
  section: render(<Heading level={5} as="h2">__CONTENT__</Heading>),
  text: render(<Text as="p">__CONTENT__</Text>),
  surface: render(<Surface as="section" padding={16}>__CONTENT__</Surface>),
  actions: render(<Flex gap={8} flexWrap="wrap" alignItems="center">__CONTENT__</Flex>),
  primary: render(<Button variant="accent" color="primary">__CONTENT__</Button>),
  submit: render(<Button variant="accent" type="submit" color="primary">__CONTENT__</Button>),
  secondary: render(<Button variant="emphasized" color="neutral">__CONTENT__</Button>),
  quiet: render(<Button color="primary">__CONTENT__</Button>),
};
