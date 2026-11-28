export const retreatContact = Object.freeze({
  phone: "919380571810",
  email: "retreataroha@gmail.com",
});

export const whatsappUrl = (phone) => "https://wa.me/" + phone;
export const displayPhone = (phone) =>
  "+" + phone.replace(/^(91)(\d{5})(\d{5})$/, "$1 $2 $3");
