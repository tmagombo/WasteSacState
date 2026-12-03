const teamList = [
    {
        name: "Arthur Jara Garcia",
        role: "Frontend",
        email: "ajaragarcia@csus.edu",
        image: "MemberPhotos/ArthurJ.jpeg"
    },
    {
        name: "Declan Morgan",
        role: "Frontend",
        email: "declanmorgan2@csus.edu",
        image: "MemberPhotos/DeclanM.jpg"
    },
    {
        name: "Wen Yu",
        role: "Backend",
        email: "wenyu@csus.edu",
        image: "MemberPhotos/WenY.jpg"
    },
    {
        name: "Brian Peart",
        role: "Backend",
        email: "bpeart@csus.edu",
        image: "MemberPhotos/BrianP.jpg"
    },
    {
        name: "Alex Gomez",
        role: "Tech Lead",
        email: "alexgomez2@csus.edu",
        image: "MemberPhotos/AlexG.jpeg"
    },
    {
        name: "Stein Subroto",
        role: "Backend",
        email: "stainsubroto@csus.edu",
        image: "MemberPhotos/SteinS.jpg"
    },
    {
        name: "Tristan Magombo",
        role: "Project Lead",
        email: "tristanmagombo@csus.edu",
        image: "MemberPhotos/TristanM.jpeg"
    }
];

const teamContainer = document.getElementById("teamContainer");
const teamCount = document.getElementById("teamCount");

if (teamContainer) {
    teamContainer.replaceChildren();

    teamList.forEach((member) => {
        const card = document.createElement("article");
        card.className = "team";

        const photo = document.createElement("img");
        photo.src = member.image;
        photo.alt = `Photo of ${member.name}`;
        photo.loading = "lazy";

        const name = document.createElement("h3");
        name.className = "name";
        name.textContent = member.name;

        const role = document.createElement("p");
        role.className = "role";
        role.textContent = member.role.trim();

        const email = document.createElement("a");
        email.className = "email";
        email.href = `mailto:${member.email}`;
        email.textContent = member.email;
        email.setAttribute("aria-label", `Email ${member.name}`);

        card.append(photo, name, role, email);
        teamContainer.appendChild(card);
    });
}

if (teamCount) {
    teamCount.textContent = `${teamList.length} Team Members`;
}
