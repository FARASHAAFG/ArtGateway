# ArtGateway API

## Project Title & Description

**ArtGateway** is a RESTful web service designed to centralize and streamline access to global artwork, artist, and museum collection data. Navigating disparate cultural databases can be challenging for developers, researchers, and art enthusiasts due to fragmented formats and restrictive access. ArtGateway solves this problem by providing a unified, multi-format API (supporting JSON, XML, and YAML) that aggregates real-world art records into clear composite views. Public users can seamlessly browse, search, and filter through centuries of art history, while authenticated administrators can manage, update, and curate database records in real time.

## Team Members

* **Farwah Bakhsh**

* **Jia-Yu Joy Ho**

## Tech Stack

- PHP
- Composer (dependency management)
- Git & GitHub (version control)
- Swagger Editor (OpenAPI validation)
- Nouto (Request testing)
- Wampoon (Apache, MariaDB servers)

## How to run our project with Wampoon

1. Make sure you have Wampoon installed on your computer, preferably in the root folder. To install Wampoon, [click here](https://wampoon-box.github.io/).

2. Clone this project and place it inside `Wampoon/htdocs`.

3. Open the project folder `ArtGateway` in VS Code.

4. Install project dependencies by running Composer. Open a terminal window in VS Code then run `.\composer.bat update`.

5. Open Wampoon and start both Apache and MariaDB servers.

6. On Wampoon, click on `phpMyAdmin` in the top right `MariaDB Server` panel to open the MariaDB server.

7. Click on `New` on the left side panel to create a new database, and call it `artgateway_db`.

8. In the main panel, click on `Import` to import the project's SQL file.

9. Click on `Choose File` and select the `artgateway_db_extra_sample.sql` file located in `C:\Wampoon\htdocs\ArtGateway\artgateway-api\data\sql\artgateway_db_extra_sample.sql`, then press on `Import` at the bottom of the page.

10. Once the database has been successfully imported, go to Wampoon and click on `localhost`.

11. On Wampoon's main page running on localhost, click on `ArtGateway`, then on `frontend`. This will land you on our main page.


## Postman / Nouto Testing
You can start testing requests by going to [`docs/QA_TEST_PLAN.md`](docs\QA_TEST_PLAN.md) to view all possible tests and expected outcomes. For Authentication needed tests, you need to use these admin credentials:

Email: `admin@admin.com`
Password: `admin123`

## API Documentation

The complete OpenAPI 3.0 specification for ArtGateway is maintained in the project repository. You can review all endpoints, request/response models, query parameters, and supported data formats in the documentation file below:

📄 [View OpenAPI Specification](docs/openapi.yaml)
