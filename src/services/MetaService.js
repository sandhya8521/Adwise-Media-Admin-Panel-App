import axios from "axios";

const metaApi = axios.create({
  baseURL: `https://graph.facebook.com/${process.env.META_GRAPH_VERSION}`,
  timeout: 15000,
});

metaApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    console.error(
      "META API ERROR:",
      error?.response?.data || error.message
    );

    return Promise.reject(error);
  }
);

export default metaApi;