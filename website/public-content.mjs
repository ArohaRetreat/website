import seed from "./content.json" with { type: "json" };

const legacySeo = {
  title: "Aroha Retreat — Nature, Meditation & Farm Life near Bengaluru",
  description: "Come as guests, leave as family. Explore Aroha Retreat at Hrudhi Farms, Kanakapura: day visits, farm stays and meditation retreats.",
};
const legacyDayDescription = "A full day on the farm: arrive after breakfast and leave after evening chai. Includes lunch, high tea, snacks and farm experiences; no overnight room.";
const legacyFarmMeals = "Share strictly vegetarian meals made using organic, farm-grown produce and seasonal flavours. Day visits include lunch, high tea and snacks; overnight packages include all meals. Aroha is alcohol-free.";
const legacyDayFaq = "Yes. The Day Visit includes lunch, high tea, swimming and farm experiences, without an overnight room.";
const day = seed.packages.find(({ id }) => id === "day");
const food = seed.experiences.find(({ id }) => id === "food");
const dayFaq = seed.faqs.find(({ question }) => question === "Can we visit without staying overnight?");

// Apply the new defaults to exact older published copy and leave editorial changes intact.
export function publicSiteContent(content) {
  return {
    ...content,
    seo: {
      title: content.seo.title === legacySeo.title ? seed.seo.title : content.seo.title,
      description: content.seo.description === legacySeo.description ? seed.seo.description : content.seo.description,
    },
    hero: content.hero.eyebrow === "HRUDHI FARMS · KANAKAPURA"
      ? { ...content.hero, eyebrow: seed.hero.eyebrow }
      : content.hero,
    packages: content.packages.map((entry) => {
      if (entry.id !== "day") return entry;
      const legacyInclusions = entry.inclusions[0] === "Vegetarian lunch from farm-grown produce" &&
        entry.inclusions[1] === "High tea and snacks";
      return {
        ...entry,
        description: entry.description === legacyDayDescription ? day.description : entry.description,
        inclusions: legacyInclusions ? [day.inclusions[0], ...entry.inclusions.slice(2)] : entry.inclusions,
      };
    }),
    experiences: content.experiences.map((entry) => entry.id === "food" && entry.description === legacyFarmMeals
      ? { ...entry, description: food.description }
      : entry),
    faqs: content.faqs.map((entry) => entry.question === dayFaq.question && entry.answer === legacyDayFaq
      ? { ...entry, answer: dayFaq.answer }
      : entry),
  };
}
